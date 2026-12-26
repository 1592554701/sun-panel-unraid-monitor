package main

import (
	"crypto/subtle"
	"encoding/binary"
	"encoding/json"
	"io"
	"math"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

type M = map[string]any

func read(p string) string { b, _ := os.ReadFile(p); return strings.TrimSpace(string(b)) }
func num(s string) float64 {
	n, e := strconv.ParseFloat(s, 64)
	if e != nil {
		return -1
	}
	return n
}
func ini(s string) M {
	r := M{}
	for l := range strings.SplitSeq(s, "\n") {
		k, v, ok := strings.Cut(l, "=")
		if ok {
			r[k] = strings.Trim(v, "\"\r")
		}
	}
	return r
}
func ups() M {
	c, e := net.DialTimeout("tcp", "127.0.0.1:3551", time.Second)
	if e != nil {
		return nil
	}
	defer c.Close()
	c.SetDeadline(time.Now().Add(time.Second))
	c.Write([]byte("\x00\x06status"))
	u := M{}
	for i := 0; i < 120; i++ {
		var n uint16
		if binary.Read(c, binary.BigEndian, &n) != nil || n == 0 {
			break
		}
		b := make([]byte, n)
		if _, e := io.ReadFull(c, b); e != nil {
			break
		}
		k, v, _ := strings.Cut(string(b), ":")
		k = strings.TrimSpace(k)
		f := strings.Fields(v)
		if len(f) > 0 && (k == "STATUS" || k == "BCHARGE" || k == "TIMELEFT") {
			u[k] = f[0]
		}
	}
	return u
}
func slow(full bool) M {
	const path = "/cache/disks.ini"
	r := M{"ups": ups()}
	if full {
		paths, _ := filepath.Glob("/sys/fs/cgroup/docker/*/cgroup.events")
		if len(paths) > 0 {
			n := 0
			for _, p := range paths {
				if strings.Contains(read(p), "populated 1") {
					n++
				}
			}
			r["containers"] = n
		}
	}
	st, e := os.Stat(path)
	if e != nil {
		return r
	}
	r["stamp"] = st.ModTime().Unix()
	devices = map[string]bool{}
	pools := []M{}
	ds := []M{}
	total, used := 0., 0.
	valid := true
	parity := 0
	for section := range strings.SplitSeq(read(path), "[\"") {
		d := ini(section)
		s := func(k string) string { v, _ := d[k].(string); return v }
		name := s("name")
		if s("type") == "Cache" {
			pools = append(pools, M{"name": name, "temp": num(s("temp")), "total": num(s("fsSize")) * 1024, "used": num(s("fsUsed")) * 1024, "sleep": num(s("spundown"))})
			continue
		}
		if !(strings.HasPrefix(name, "disk") || strings.HasPrefix(name, "parity")) {
			continue
		}
		if s("device") == "" && s("idSb") == "" && s("id") == "" {
			continue
		}
		devices[s("device")] = true
		bad := s("status") != "DISK_OK" || num(s("numErrors")) > 0 || s("device") == ""
		if strings.HasPrefix(name, "disk") {
			a, b := num(s("fsSize")), num(s("fsUsed"))
			if a <= 0 || b < 0 || b > a || s("fsStatus") != "Mounted" {
				valid = false
			}
			total += a
			used += b
		} else {
			parity++
		}
		ds = append(ds, M{"name": name, "sleep": num(s("spundown")), "temp": num(s("temp")), "bad": bad, "status": s("status"), "errors": num(s("numErrors"))})
	}
	v := ini(read("/cache/var.ini"))
	r["pools"] = pools
	r["state"] = v["mdState"]
	r["disks"] = ds
	r["parity"] = parity
	if valid && total > 0 {
		r["total"] = total * 1024
		r["used"] = used * 1024
	}
	if num(str(v["mdResync"])) > 0 || num(str(v["mdResyncPos"])) > 0 {
		if size := num(str(v["mdResyncSize"])); size > 0 {
			r["check"] = 100 * num(str(v["mdResyncPos"])) / size
			r["action"] = v["mdResyncAction"]
		}
	}
	if vs, e := os.Stat("/cache/var.ini"); e == nil {
		r["stateStamp"] = vs.ModTime().Unix()
	}
	return r
}
func str(a any) string { s, _ := a.(string); return s }

var buf atomic.Value

func main() {
	key := read("/key")
	if len(key) < 32 {
		panic("key")
	}
	version := strings.Trim(strings.TrimPrefix(read("/version"), "version="), "\"")
	iface := os.Getenv("IFACE")
	full := os.Getenv("FULL") == "1"
	started = time.Now().Unix()
	go func() {
		var prev, idle, rx, tx, last float64
		var a M
		hist := []int{}
		tick := time.NewTicker(5 * time.Second)
		for i := 0; ; i++ {
			now := time.Now().Unix()
			resetDay(now)
			if i%6 == 0 {
				a = slow(full)
				observe(a, now)
			}
			t := num(strings.Fields(read("/proc/uptime"))[0])
			f := strings.Fields(strings.SplitN(read("/proc/stat"), "\n", 2)[0])
			sum := 0.
			for _, x := range f[1:9] {
				sum += num(x)
			}
			id := num(f[4]) + num(f[5])
			m := M{"array": a, "version": version, "uptime": t, "at": time.Now().Unix(), "iface": iface, "full": full}
			if sum > prev && prev > 0 {
				cpu := int(math.Round(100 * max(0., 1-(id-idle)/(sum-prev))))
				hist = append(hist, cpu)
				if len(hist) > 360 {
					hist = hist[1:]
				}
				m["cpu"] = cpu
				m["history"] = hist
			}
			prev, idle = sum, id
			for l := range strings.SplitSeq(read("/proc/meminfo"), "\n") {
				b := strings.Fields(l)
				if len(b) > 1 && (b[0] == "MemTotal:" || b[0] == "MemAvailable:") {
					m[b[0]] = num(b[1]) * 1024
				}
			}
			diskIO(m, t-last)
			for l := range strings.SplitSeq(read("/proc/net/dev"), "\n") {
				k, v, _ := strings.Cut(l, ":")
				if strings.TrimSpace(k) == iface {
					b := strings.Fields(v)
					if len(b) < 16 {
						continue
					}
					x, y := num(b[0]), num(b[8])
					if last > 0 && t > last && x >= rx && y >= tx {
						downToday += x - rx
						upToday += y - tx
						m["down"] = (x - rx) / (t - last)
						m["up"] = (y - tx) / (t - last)
					}
					rx, tx, last = x, y, t
				}
			}
			sensors("/sys/class/hwmon", m)
			extra(m, t, i)
			if data, e := json.Marshal(m); e == nil {
				buf.Store(data)
			}
			<-tick.C
		}
	}()
	srv := http.Server{Addr: os.Getenv("LISTEN"), ReadTimeout: 4 * time.Second, WriteTimeout: 4 * time.Second, IdleTimeout: 15 * time.Second, MaxHeaderBytes: 4096, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" || r.URL.Path != "/v2" || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Monitor-Key")), []byte(key)) != 1 {
			http.NotFound(w, r)
			return
		}
		data, ok := buf.Load().([]byte)
		if r.URL.RawQuery == "history=1" {
			data, ok = daily.Load().([]byte)
		}
		if !ok {
			w.WriteHeader(503)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(data)
	})}
	panic(srv.ListenAndServe())
}

type drive struct {
	state             int
	since, wake, seen int64
	count             int
	line              string
}

var tracks = map[string]*drive{}
var devices = map[string]bool{}
var day int64
var downToday, upToday float64
var allSince, started int64
var previous = map[string][2]float64{}
var daily atomic.Value
var series = [][5]int64{}

func resetDay(now int64) {
	if today := (now + 8*3600) / 86400; today != day {
		day = today
		downToday = 0
		upToday = 0
		for _, q := range tracks {
			q.count = 0
		}
	}
}
func observe(a M, now int64) {
	ds, _ := a["disks"].([]M)
	stamp, _ := a["stamp"].(int64)
	all := len(ds) > 0
	for _, d := range ds {
		n := str(d["name"])
		q := tracks[n]
		if q == nil {
			q = &drive{state: -1}
			tracks[n] = q
		}
		s := int(d["sleep"].(float64))
		if now-stamp > 180 || d["bad"] == true {
			s = -1
		}
		if now-q.seen > 50 {
			q.state = -1
			q.since = 0
		}
		if s != q.state {
			q.since = now
			if q.state == 1 && s == 0 {
				q.count++
				q.wake = now
			}
		}
		q.seen = now
		q.state = s
		if s != 1 {
			all = false
		}
		code := "?"
		if s == 0 {
			code = "0"
		} else if s == 1 {
			code = "1"
		}
		q.line += code
		if len(q.line) > 2880 {
			q.line = q.line[1:]
		}
		d["since"] = q.since
		d["wakes"] = q.count
		d["lastWake"] = q.wake
		known := strings.Count(q.line, "1") + strings.Count(q.line, "0")
		if known > 0 {
			d["ratio"] = 100 * strings.Count(q.line, "1") / known
		}
	}
	if !all {
		allSince = 0
	} else if allSince == 0 {
		allSince = now
	}
	a["allSince"] = allSince
}
func diskIO(m M, elapsed float64) {
	next := map[string][2]float64{}
	r, w := 0., 0.
	ok := len(devices) > 0
	for l := range strings.SplitSeq(read("/proc/diskstats"), "\n") {
		f := strings.Fields(l)
		if len(f) < 10 || !devices[f[2]] {
			continue
		}
		x, y := num(f[5]), num(f[9])
		next[f[2]] = [2]float64{x, y}
		b, found := previous[f[2]]
		if !found || x < b[0] || y < b[1] {
			ok = false
			continue
		}
		r += x - b[0]
		w += y - b[1]
	}
	previous = next
	if ok && len(next) == len(devices) && elapsed > 0 {
		m["read"] = r * 512 / elapsed
		m["write"] = w * 512 / elapsed
	}
}

var oldJ, oldTime float64

func extra(m M, t float64, i int) {
	m["started"] = started
	m["todayDown"] = downToday
	m["todayUp"] = upToday
	m["load"] = strings.Fields(read("/proc/loadavg"))[0]
	mhz := 0.
	cnt := 0
	for l := range strings.SplitSeq(read("/proc/cpuinfo"), "\n") {
		if strings.HasPrefix(l, "cpu MHz") {
			_, v, _ := strings.Cut(l, ":")
			mhz += num(strings.TrimSpace(v))
			cnt++
		}
	}
	if cnt > 0 {
		m["mhz"] = int(mhz / float64(cnt))
	}
	j := num(read("/sys/class/powercap/intel-rapl:0/energy_uj"))
	if j > oldJ && oldJ > 0 && t > oldTime {
		m["watts"] = math.Round((j-oldJ)/1e6/(t-oldTime)*10) / 10
	}
	oldJ = j
	oldTime = t
	for l := range strings.SplitSeq(read("/proc/self/status"), "\n") {
		if strings.HasPrefix(l, "VmRSS:") {
			m["rss"] = num(strings.Fields(l)[1])
		}
	}
	if i%12 == 1 {
		f := func(k string) float64 { v, _ := m[k].(float64); return v }
		cpu, _ := m["cpu"].(int)
		series = append(series, [5]int64{time.Now().Unix(), int64(cpu), int64(100 - 100*f("MemAvailable:")/max(1., f("MemTotal:"))), int64(f("down")), int64(f("up"))})
		if len(series) > 1440 {
			series = series[1:]
		}
	}
	if i%6 == 0 || i == 1 {
		lines := M{}
		for n, q := range tracks {
			lines[n] = q.line
		}
		b, _ := json.Marshal(M{"series": series, "lines": lines})
		daily.Store(b)
	}
}

// Discover hwmon channels without invoking sensors, SMART or drive utilities.
func sensors(root string, m M) {
	dirs, _ := filepath.Glob(filepath.Join(root, "hwmon*"))
	list := []M{}
	legacy := M{}
	best := 0.
	source := ""
	counts := map[string]int{}
	for _, dir := range dirs {
		real, e := filepath.EvalSymlinks(dir)
		if e != nil {
			continue
		}
		blocked := false
		for _, part := range []string{"/nvme", "/block/", "/ata", "/scsi", "/host", "/target", "/virtio", "/drm/", "/sas_", "/mmc"} {
			if strings.Contains(real, part) {
				blocked = true
			}
		}
		if blocked {
			continue
		}
		chip := read(filepath.Join(dir, "name"))
		if chip == "" || chip == "drivetemp" || chip == "nvme" {
			continue
		}
		if chip == "coretemp" || chip == "k10temp" || chip == "k8temp" || chip == "zenpower" || chip == "cpu_thermal" || chip == "cpu_thermal_zone" || chip == "x86_pkg_temp" {
			rank := 0
			v := 0.
			label := ""
			inputs, _ := filepath.Glob(filepath.Join(dir, "temp[0-9]*_input"))
			for _, p := range inputs {
				l := read(strings.TrimSuffix(p, "_input") + "_label")
				x := num(read(p))
				if x <= 0 || x >= 130000 {
					continue
				}
				r := 0
				switch {
				case l == "Tdie" || strings.HasPrefix(l, "Package id"):
					r = 4
				case l == "Tctl":
					r = 3
				case strings.HasPrefix(l, "Core ") || chip == "k8temp":
					r = 2
				case filepath.Base(p) == "temp1_input" && l == "":
					r = 1
				}
				if r > 0 && (r > rank || r == rank && x > v) {
					rank = r
					v = x
					label = l
				}
			}
			if v > best {
				best = v
				source = strings.TrimSpace(chip + " " + label)
			}
			continue
		}
		inputs, _ := filepath.Glob(filepath.Join(dir, "fan[0-9]*_input"))
		if len(inputs) == 0 {
			continue
		}
		counts[chip]++
		id := chip
		if counts[chip] > 1 {
			id += "#" + strconv.Itoa(counts[chip])
		}
		sort.Slice(inputs, func(i, j int) bool {
			return len(inputs[i]) < len(inputs[j]) || len(inputs[i]) == len(inputs[j]) && inputs[i] < inputs[j]
		})
		for _, p := range inputs {
			stem := strings.TrimSuffix(p, "_input")
			ch := filepath.Base(stem)
			rpm := num(read(p))
			if rpm < 0 || rpm > 100000 {
				continue
			}
			label := read(stem + "_label")
			list = append(list, M{"chip": id, "channel": ch, "label": label, "rpm": rpm})
			if _, exists := legacy[ch]; !exists || chip == "nct6797" {
				legacy[ch] = rpm
			}
		}
	}
	if best > 0 {
		m["temp"] = math.Round(best / 1000)
		m["tempSource"] = source
	}
	m["fans"] = legacy
	m["fanChannels"] = list
	m["collectorVersion"] = "2.4.0"
}
