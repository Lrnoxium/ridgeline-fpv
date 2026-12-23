# Dünya ve model üretimi

`a/` klasöründeki dosyaları üreten betikler. Simülatörü çalıştırmak ya da APK derlemek için gerekmezler.

Bunlar tek bir makinede adım adım çalıştırıldı, tek komutluk bir derleme zinciri değildir. Yollar bu klasöre göre uyarlandı ama uyarlanmış halleri baştan sona yeniden denenmedi. Kaynak taramaların `assets/` altında (`tex`, `models`, `hdr`), ara dosyaların `out/` ve `out/tmp/` altında olması beklenir.

| Betik | Ürettiği |
|---|---|
| `terrain.c`, `export_terrain.py` | Yükseklik haritası, aşınma, zemin karışımı |
| `sky.py`, `water.py` | Gökyüzü, ışık katsayıları, su dalgaları |
| `structures.py`, `props1.py`, `extras.py` | Viyadük, harabe ve eşyalar |
| `lm.c`, `export_struct.py` | Işık haritası |
| `rast.c`, `rast.py`, `treebake.py`, `treecards.py`, `leafb.py`, `finishcards.py`, `putcards.py` | Ağaçlar |
| `cover.py`, `packtex.py`, `packmat.py`, `label.py` | Bitki örtüsü ve dokular |
| `modules.py`, `drone.py` | Drone parçaları |
| `simp.mjs`, `pack.py` | Sadeleştirme ve paketleme |

Python paketleri: numpy, scipy, opencv-python, pillow, scikit-learn, fast-simplification, bpy. C dosyaları `gcc -O3 -shared -fPIC` ile `lib<ad>.so` olarak derlenir; `terrain.c` ayrı bir programdır. `simp.mjs` için `npm install meshoptimizer` gerekir.
