# Actualizaciones APK mediante GitHub Releases

> Procedimiento operativo para compilar una APK local, publicarla en GitHub y
> activar el botón **Configuración → Versión y actualizaciones → Buscar
> actualizaciones**.

## 1. Cómo funciona el actualizador

La app móvil:

1. Lee su versión instalada desde `expo.version` en `apps/mobile/app.json`.
2. Consulta `https://api.github.com/repos/HUGOxBOSSx/Baby-buddy/releases/latest`.
3. Compara el `tag_name` de la release con la versión instalada.
4. Si el tag es mayor, busca el primer asset cuyo nombre termine en `.apk`.
5. Muestra la descarga directa o, si la release no está disponible, abre la
   página pública de Releases.

La lógica está en `apps/mobile/lib/updates.ts`.

Condiciones que deben cumplirse:

- La release debe ser **pública**, no borrador y no prerelease.
- El tag debe tener formato semántico, por ejemplo `v0.5.0`.
- La APK debe estar adjunta a la release con extensión `.apk`.
- La versión instalada debe ser menor que el tag publicado.
- La release debe ser la más reciente en `/releases/latest`.

Este mecanismo **no instala automáticamente** la APK. Detecta, informa y abre la
descarga; el usuario confirma la instalación en Android.

## 2. Requisitos locales

- Node.js 24 y npm 11.
- JDK 17 disponible en `JAVA_HOME`.
- Android SDK disponible en `ANDROID_HOME` o `ANDROID_SDK_ROOT`.
- GitHub CLI (`gh`) autenticado con permiso `repo` sobre el repositorio.
- Variables `EXPO_PUBLIC_*` en `~/.baby-buddy-mx.env` o en `.env.local` si la
  compilación debe incluir Supabase u otros servicios.

Verificación rápida:

```powershell
node --version
npm --version
java -version
gh auth status
```

## 3. Preparar la versión

Antes de compilar, editar `apps/mobile/app.json`:

```json
{
  "expo": {
    "version": "0.5.0",
    "android": {
      "versionCode": 19
    }
  }
}
```

Reglas:

- `version` usa semver y debe crecer en cada release publicada.
- `android.versionCode` debe ser un entero estrictamente mayor al anterior.
- Un cambio solo de documentación no requiere una nueva APK.
- Nunca reutilizar una versión para contenido diferente.

El script sincroniza `version` y `versionCode` en el proyecto Android generado.

## 4. Validar antes de compilar

Desde la raíz del repositorio:

```powershell
npm run typecheck
npm run lint
npm run test
npm run build:web
npm run export:mobile
```

La suite E2E completa es opcional para una compilación rápida, pero es
obligatoria antes de un lanzamiento formal:

```powershell
node e2e/run.mjs --tier=all
```

## 5. Compilar la APK localmente

Compilación incremental:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk-local.ps1 -Tag 0.5.0
```

Compilación limpia cuando cambiaron plugins nativos, permisos, iconos o
dependencias Android:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk-local.ps1 -Tag 0.5.0 -CleanPrebuild
```

Arquitecturas:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk-local.ps1 -Tag 0.5.0 -Architectures arm64-v8a
```

Salida esperada:

```text
dist-apk/baby-buddy-mx-v0.5.0.apk
```

`dist-apk/` está ignorado por Git; la APK no se versiona en el repositorio.

## 6. Publicar en GitHub Releases

Primero confirmar que el código de la versión ya está en la rama remota:

```powershell
git status
git add -A
git commit -m "feat: release v0.5.0"
git push origin HEAD
```

Después compilar y publicar en un solo paso:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk-local.ps1 -Tag 0.5.0 -Upload
```

El script:

- crea la release `v0.5.0` si no existe;
- usa la rama actual como target;
- adjunta `baby-buddy-mx-v0.5.0.apk`;
- si la release ya existe, reemplaza el asset con `--clobber`.

Las notas generadas por el script son técnicas. Para que aparezcan en la app,
editarlas después de publicar:

```powershell
gh release edit v0.5.0 --notes "Incluye acceso rápido a Plan Pro, detalles visuales de beneficios, precios actualizados y activación beta en web y móvil."
```

La app muestra como máximo los primeros 260 caracteres de esas notas.

## 7. Firma de la APK

Para instalar una actualización **encima de la versión existente sin
desinstalarla**, Android exige que ambas APK tengan la misma identidad de firma.

Firma recomendada:

1. Conservar el keystore release en un lugar privado y respaldado.
2. No versionar `*.keystore`, contraseñas ni archivos `.env`.
3. Configurar para la compilación local:

```powershell
$env:ANDROID_KEYSTORE_PASSWORD = "..."
$env:ANDROID_KEY_ALIAS = "..."
$env:ANDROID_KEY_PASSWORD = "..."
```

El script usa `android/app/release.keystore` cuando existe y las variables están
definidas. Para GitHub Actions, el keystore se configura mediante los secretos:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Si no hay keystore release configurado, Gradle usa la firma debug. En este
proyecto la clave utilizada se encuentra en:

```text
apps/mobile/android/app/debug.keystore
```

Está ignorada por Git porque toda la carpeta Android es generada, pero debe
conservarse: su certificado coincide con el de la APK `v0.4.4` publicada y con
las compilaciones locales previas. El script respalda esta clave antes de un
`-CleanPrebuild` y la restaura después.

No borrar manualmente `debug.keystore` sin respaldarlo. Si se genera otra clave,
las actualizaciones directas dejarán de ser compatibles. Para producción se
recomienda migrar a un keystore release propio y conservarlo fuera del
repositorio.

Verificar la firma de una APK:

```powershell
& "$env:ANDROID_HOME\build-tools\<version>\apksigner.bat" verify --print-certs .\dist-apk\baby-buddy-mx-v0.5.0.apk
```

Si la firma cambió y la app anterior está instalada, será necesario
desinstalarla antes de instalar la nueva. Esa acción elimina los datos locales
que no se hayan respaldado.

## 8. Verificar la publicación

Comprobar la release y el asset:

```powershell
gh release view v0.5.0 --json tagName,isDraft,isPrerelease,assets,url
```

Comprobar que GitHub la considera la última release:

```powershell
gh api repos/HUGOxBOSSx/Baby-buddy/releases/latest --jq '.tag_name, .html_url'
```

Debe devolver `v0.5.0` y una URL. Si devuelve una release anterior, revisar que
`v0.5.0` no sea borrador o prerelease.

Prueba funcional:

1. Instalar la APK anterior, por ejemplo `v0.4.4`.
2. Abrir **Configuración → Versión y actualizaciones**.
3. Pulsar **Buscar actualizaciones**.
4. Confirmar estado “Nueva versión disponible: v0.5.0”.
5. Verificar que el botón de descarga abre la APK o la página de Releases.
6. Instalar `v0.5.0` y repetir la búsqueda.
7. Confirmar “✓ Tienes la última versión instalada (v0.5.0)”.

## 9. Solución de problemas

- **Sigue apareciendo una versión anterior:** `/releases/latest` solo considera
  releases públicas, no borradores ni prereleases.
- **No hay botón de descarga:** la release no contiene un asset `.apk`.
- **No detecta la actualización:** `version` no aumentó o el tag no es mayor.
- **Error 401, 403 o 404:** repositorio privado, release inexistente o límite de
  GitHub. La app ofrece abrir Releases manualmente.
- **Android rechaza la instalación:** la firma no coincide; usar el keystore
  original o desinstalar después de respaldar.
- **La APK no incluye Supabase:** exportar las variables `EXPO_PUBLIC_*` antes de
  compilar o guardarlas en `.env.local`.
- **Cambios nativos no aparecen:** recompilar con `-CleanPrebuild`.

## 10. Lista de verificación de release

- [ ] Cambios revisados y suite de validación aprobada.
- [ ] `version` y `versionCode` incrementados.
- [ ] Documentación y notas de versión actualizadas.
- [ ] Código confirmado y subido a GitHub.
- [ ] APK compilada con la arquitectura esperada.
- [ ] Firma compatible con la versión instalada.
- [ ] Release pública con el asset `.apk`.
- [ ] `/releases/latest` devuelve el tag nuevo.
- [ ] Actualización detectada desde la versión anterior.
- [ ] Versión nueva se muestra como actualizada.

