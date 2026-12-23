#!/bin/bash
# Builds the signed APK from the simulator's web files. Usage: ./build.sh [output.apk]
# Debian/Ubuntu packages: default-jdk-headless aapt apksigner zipalign dalvik-exchange android-framework-res libandroid-23-java zip python3
# Signing key: KEYSTORE, KEYPASS_FILE and KEYALIAS, or sign/release.p12 + sign/pass.txt. With neither, a local test key is made.
set -e
cd "$(dirname "$0")"; unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
SITE=$(cd .. && pwd); OUT=${1:-build/Ridgeline-FPV-1.2.1.apk}
FW=/usr/share/android-framework-res/framework-res.apk; SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
KEY=${KEYSTORE:-sign/release.p12}; PASS=${KEYPASS_FILE:-sign/pass.txt}; ALIAS=${KEYALIAS:-release}
if [ ! -f "$KEY" ]; then
  KEY=sign/test.p12; PASS=sign/test-pass.txt; ALIAS=test; mkdir -p sign
  [ -f "$KEY" ] || { head -c 18 /dev/urandom | base64 | tr -d '/+=\n' > "$PASS"; keytool -genkeypair -keystore "$KEY" -storetype PKCS12 -storepass:file "$PASS" -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Ridgeline FPV test" 2>/dev/null; }
  echo "No release key: signing with a local test key. This APK cannot be installed over a released one."
fi
rm -rf build; mkdir -p build/{stubs,classes,assets/www/{js,a,fonts}}
# page: same files as the web version, with the fonts and their licence inside the package
cp $SITE/js/*.js build/assets/www/js/; cp $SITE/a/* build/assets/www/a/
for w in 400 500 600 700; do for s in latin latin-ext; do cp fonts/saira-semi-condensed-$s-$w-normal.woff2 build/assets/www/fonts/; done; done; cp fonts/OFL.txt build/assets/www/fonts/
python3 - <<'P'
import re
s=open('../index.html').read()
s,n1=re.subn(r'<link rel="preconnect"[^\n]*\n<link rel="stylesheet" href="https://fonts[^\n]*\n','<link rel="stylesheet" href="./fonts/fonts.css">\n',s); s,n2=re.subn(r'<meta name="description"[^\n]*\n','',s); assert n1==1 and n2==1 and 'https://' not in s
open('build/assets/www/index.html','w').write(s)
o=''
for w in (400,500,600,700):
    for sub,r in (('latin-ext','U+0100-02BA,U+1E00-1E9F,U+20A0-20C0'),('latin','U+0000-00FF,U+0131,U+2000-206F,U+2190-2193,U+2212')):
        o+=f'@font-face{{font-family:"Saira Semi Condensed";font-weight:{w};font-display:swap;src:url(saira-semi-condensed-{sub}-{w}-normal.woff2) format("woff2");unicode-range:{r}}}\n'
open('build/assets/www/fonts/fonts.css','w').write(o)
P
# code: a few classes newer than the class library are declared as empty stand-ins for the compiler only
javac -nowarn -source 8 -target 8 -bootclasspath $SDK -d build/stubs $(find stubs -name '*.java') 2>&1 | grep -v "^warning\|^[0-9] warning\|^Note" || true
javac -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath build/stubs:$SDK -d build/classes $(find src -name '*.java')
(cd build && dalvik-exchange --dex --min-sdk-version=26 --output=classes.dex classes)
# resources and manifest
aapt2 compile --dir res -o build/res.zip
aapt2 link -I $FW --manifest AndroidManifest.xml -A build/assets -o build/base.apk --min-sdk-version 26 --target-sdk-version 34 --version-code 4 --version-name 1.2.1 -0 webp -0 jpg -0 woff2 build/res.zip
(cd build && zip -q -X base.apk classes.dex)
zipalign -f -p 4 build/base.apk build/aligned.apk
apksigner sign --ks "$KEY" --ks-type PKCS12 --ks-pass "file:$PASS" --ks-key-alias "$ALIAS" --min-sdk-version 26 --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" build/aligned.apk
ls -la "$OUT"
