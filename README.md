# Ridgeline FPV

Telefon ve bilgisayar için gerçekçi FPV drone simülatörü. Garajda frame, motor, pervane, stack, pil ve kamera seçip kendi dronunu kurarsın; ağırlık, itki ve uçuş hissi seçtiğin parçalara göre hesaplanır.

![Kalkış pistinden vadi](docs/ucus.jpg)

| Garaj | Takip kamerası |
|---|---|
| ![Garaj ekranı](docs/garaj.jpg) | ![Kalkış pistindeki drone](docs/kalkis.jpg) |

## Kurulum

**Android:** [Ridgeline-FPV-1.2.1.apk dosyasını indir](https://github.com/Lrnoxium/ridgeline-fpv/releases/download/v1.2.1/Ridgeline-FPV-1.2.1.apk) (15 MB) ve telefonda aç. Bütün sürümler [Releases](https://github.com/Lrnoxium/ridgeline-fpv/releases) sayfasında. Android 8 veya üstü gerekir. Telefon sorarsa bu kaynaktan yüklemeye izin ver. Uygulama internet izni istemez, her şey paketin içindedir.

<sub>SHA-256: <code>da7d29a977b83384d9e9a9c8bf39bee3756b7049f159670eef3476b678c84af2</code></sub>

**Tarayıcı:** Kurulum gerekmez, yalnızca dosyaları sunacak küçük bir sunucu yeter:

```bash
python3 -m http.server 8000
# sonra http://localhost:8000
```

`index.html` dosyasına çift tıklamak çalışmaz, çünkü tarayıcılar modülleri `file://` üzerinden yüklemez.

## Kumanda

| | Gaz ve yaw | Pitch ve roll | Diğer |
|---|---|---|---|
| Dokunmatik (Mode 2) | Sol çubuk | Sağ çubuk | Gaz bıraktığın yerde kalır |
| Klavye | W/S, A/D | Ok tuşları | Boşluk: motor, R: yeniden, C: kamera |
| Radyo ya da oyun kolu | USB veya Bluetooth | | Ayarlar > Kumandayı tanıt |

Uçuş modları: Kolay, Angle, Acro.

## Neler var

- **Parçalar:** 9 frame, 14 motor, 11 pervane, 6 stack, 13 pil, 6 görüntü sistemi ve 8 hazır kurulum.
- **Fizik:** Saniyede 1000 adım. Her pervane 30 kanat parçasına bölünüp hava akışı ayrı ayrı çözülür. Motor akımı ve sıcaklığı, pil çökmesi, propwash, yer etkisi, kol esnemesi ve çarpma hasarı buradan doğar.
- **Uçuş kontrolü:** Betaflight ölçeğinde PID ve rate ayarları.
- **Dünya:** 4 km'lik vadi; orman, göl, viyadük, harabe, kanyon ve yarış pisti. Güneşli, gün batımı ve sisli hava.
- **Çizim:** Kütüphanesiz WebGL2 motoru, dört kalite seviyesi ve telefona göre kendini ayarlayan otomatik kalite.

## Klasörler

| Yol | İçerik |
|---|---|
| `index.html`, `js/` | Simülatörün kendisi |
| `a/` | Arazi, ağaç, doku ve gökyüzü dosyaları |
| `apk/` | Hazır, imzalı Android paketi |
| `android/` | Android uygulaması ve derleme betiği |
| `tests/` | Grafiksiz uçuş denemesi (`node tests/parcalar.mjs`) |
| `tools/` | `a/` içindeki dosyaları üreten betikler |

`js/` içinde: `physics.js` uçuş fiziği, `craft.js` ve `parts.js` parçalar, `render.js` ve `shaders.js` çizim, `world.js` ve `scene.js` dünya, `garage.js` garaj, `input.js` ve `native.js` kumanda, `main.js` akış ve menüler.

## APK derleme

Debian ya da Ubuntu'da:

```bash
sudo apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange \
  android-framework-res libandroid-23-java zip python3
cd android && ./build.sh
```

İmza anahtarı bu depoda yoktur. Anahtar bulunamazsa betik bir deneme anahtarı üretir; o APK, buradaki hazır APK'nın üstüne kurulamaz. Kendi anahtarın için `KEYSTORE`, `KEYPASS_FILE` ve `KEYALIAS` değişkenlerini kullan.

## Kaynaklar

Üçüncü taraf dosyalar ve lisansları [KAYNAKLAR.md](KAYNAKLAR.md) içinde. Parça adları gerçek ürünleri anlatmak için kullanıldı; bu proje o markalarla bağlantılı değildir.

## Hazırlayanlar

[Lrnoxium](https://github.com/Lrnoxium), [Claude](https://claude.com) ile birlikte.
