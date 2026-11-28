# Jabr — Android tətbiqi (Trusted Web Activity)

jabr.az-ı Chrome vasitəsilə tam ekranda açan Android tətbiqi (paket `az.jabr.app`). Kod yazılmayıb — `androidbrowserhelper`-in `LauncherActivity`-si manifestdən idarə olunur.

- Tam ekran üçün sayt `/.well-known/assetlinks.json` faylında imza açarının SHA-256 barmaq izini dərc edir (`public/.well-known/assetlinks.json`).
- İmza açarı (`*.jks`) **repo-da saxlanmır**. Yeniləmələr eyni açarla imzalanmalıdır.

## Qurmaq
```bash
export ANDROID_HOME=/path/to/android-sdk   # platforms;android-35, build-tools;35.0.0
export JABR_KS=/path/to/jabr-imza-acari.jks JABR_KS_PW='***'
gradle assembleRelease      # app/build/outputs/apk/release/app-release.apk
gradle bundleRelease        # Google Play üçün .aab
```
Yeni versiyada `app/build.gradle`-da `versionCode`-u artırın.
