package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestSensors(t *testing.T) {
	root := t.TempDir()
	add := func(n string, files map[string]string) {
		dir := filepath.Join(root, "hwmon"+n)
		if e := os.MkdirAll(dir, 0700); e != nil {
			t.Fatal(e)
		}
		for k, v := range files {
			if e := os.WriteFile(filepath.Join(dir, k), []byte(v), 0600); e != nil {
				t.Fatal(e)
			}
		}
	}
	add("0", map[string]string{"name": "nvme", "temp1_input": "99000", "fan1_input": "4500"})
	add("1", map[string]string{"name": "k10temp", "temp1_label": "Tctl", "temp1_input": "74000", "temp2_label": "Tdie", "temp2_input": "54000"})
	add("2", map[string]string{"name": "it8688", "fan1_input": "0", "fan2_input": "880", "fan2_label": "CPU", "fan10_input": "1700", "fan4_input": "error"})
	add("3", map[string]string{"name": "nct6797", "fan2_input": "932", "fan5_input": "0"})
	add("4", map[string]string{"name": "it8688", "fan1_input": "775"})
	add("5", map[string]string{"name": "drivetemp", "fan1_input": "5000"})
	m := M{}
	sensors(root, m)
	f := m["fanChannels"].([]M)
	if len(f) != 6 || f[1]["label"] != "CPU" || f[5]["chip"] != "it8688#2" || m["fans"].(M)["fan2"] != 932. || m["temp"] != 54. {
		t.Fatal(m)
	}
	add("6", map[string]string{"name": "coretemp", "temp1_label": "Package id 0", "temp1_input": "65000", "temp2_label": "Core 0", "temp2_input": "71000"})
	sensors(root, m)
	if m["temp"] != 65. {
		t.Fatal(m)
	}
}
