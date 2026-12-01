# Calendario de Dariana ❤️

Proyecto web adaptable a móvil, con modo claro/oscuro, 32 puertas (1–31 de diciembre de 2026 y 1 de enero de 2027), panel de edición para María, fotografías, Spotify y cheques canjeables.

## Importante
Este ZIP es el proyecto listo para configurar y publicar, no una web ya alojada. Para compartir un enlace entre dos móviles hace falta conectar Firebase y desplegarlo en un servicio de hosting. No incluyas contenido íntimo: cualquiera que tenga el enlace podrá ver los días que ya estén abiertos.

## 1. Crear Firebase
1. Entra en https://console.firebase.google.com/ y crea un proyecto.
2. Añade una aplicación web y copia la configuración.
3. En Authentication > Sign-in method activa **Email/Password**.
4. En Authentication > Users crea el usuario de María con su correo y una contraseña segura.
5. En Firestore Database crea una base de datos en modo producción.
6. En Storage activa Firebase Storage.
7. Copia `public/firebase-config.example.js` como `public/firebase-config.js` y rellena los valores de Firebase y `OWNER_EMAIL`.
8. Sustituye `TU_CORREO` en `firestore.rules` y `storage.rules` por el mismo correo de María y publica las reglas.

## 2. Ejecutar y publicar
Necesitas Node.js instalado.
```bash
npm install
npm run dev
```
Para publicar con Firebase Hosting:
```bash
npm install -g firebase-tools
firebase login
firebase init hosting
```
Selecciona el proyecto, `dist` como directorio público y configura la aplicación como SPA. Después:
```bash
npm run build
firebase deploy
```
Firebase mostrará la URL pública que podrás enviar a Dariana.

## 3. Modo María
Abre la web con `?admin=1` al final de la URL (por ejemplo `https://tu-web.web.app/?admin=1`). Aparecerá el botón **Modo María** para iniciar sesión. Tras iniciar sesión, solo la cuenta propietaria verá el botón. Puedes elegir día, tipo, título, texto, hasta cuatro fotos y enlace de Spotify. Al guardar se publica el contenido en Firestore.

## 4. Reglas y notas de seguridad
- Firestore bloquea la lectura pública de días futuros mediante `openAt`; las fechas se calculan para Europe/Madrid en la interfaz.
- La cuenta propietaria puede leer y editar todos los días.
- Para un uso con fotografías privadas y máxima seguridad, conviene ampliar Storage Rules con una comprobación de fecha del día asociado (por ejemplo mediante Cloud Functions). Las URLs de descarga de Firebase Storage son enlaces portadores; no compartas los enlaces de fotos por separado. El acceso a las fotos se basa en que sus URLs no se exponen hasta que Firestore publica el día.
- Las puertas se muestran en el calendario aunque aún no tengan contenido. Si se abre una fecha sin sorpresa publicada, aparece un mensaje de preparación.
- Los cheques guardan el estado canjeado en Firestore.
- El botón de tema guarda la preferencia en el dispositivo.

## 5. Personalización
El texto de bienvenida está en `index.html`. Los colores, tipografías, puertas y estilos están en `style.css`.
