# Temper Board online

Pizarra de análisis de pali y sánscrito con **clase en directo**: tú analizas en tu pizarra y tus estudiantes la siguen en tiempo real desde su navegador, cada uno en su idioma.

## Ponerlo online (gratis, en Render) — igual que ClassQuiz

1. En GitHub crea un repositorio nuevo (por ejemplo `temper-board`) y sube **el contenido** de esta carpeta: `server.js`, `package.json`, `README.md` y la carpeta `public` (con `index.html` dentro). Comprueba que en GitHub ves `public/` y `server.js` al mismo nivel.
2. En Render: **+ New → Web Service** → elige el repositorio.
   - Language: **Node** · Build Command: `npm install` · Start Command: `node server.js` · Region: **Frankfurt** · Instance Type: **Free**
3. Cuando diga **Live**, tu dirección será algo como `https://temper-board.onrender.com`.

El plan gratuito se duerme tras 15 minutos sin uso: abre la página un par de minutos antes de clase.

## Dar una clase en directo (pizarra compartida)

1. Abre tu dirección de Render, elige la oración y pulsa **📡 En directo** en la pizarra.
2. Comparte el enlace, el código de 6 letras o el QR con tus estudiantes.
3. **Todos los conectados editan la misma pizarra**: mover palabras, analizar, compuestos, sintaxis, dibujar, notas… y todos ven lo mismo al instante. También comparten tu texto base: cualquiera puede pulsar «◂ Texto» y abrir otra oración para todos.
4. En el diálogo 📡 tienes la casilla **«Los estudiantes pueden editar»**: desmárcala para que solo tú puedas editar y ellos solo miren; márcala de nuevo para devolverles la edición.
5. Cada uno puede descargar la pantalla en PNG o guardarla en sus pantallas. Si alguien abre otra oración, la pizarra anterior se guarda sola en tus pantallas.
6. ↶ Deshacer solo deshace tus propios cambios: no borra el trabajo de los demás.
7. Al acabar: **📡 → Terminar la clase en directo**. Cada estudiante se queda con una copia de la pizarra.

## Análisis automático (✨ Analizar)

- **Analizador rápido (sin internet):** reconoce terminaciones, pronombres, verbos e indeclinables frecuentes. Es orientativo: revisa siempre.
- **Análisis con IA:** pulsa **⚙ Configurar IA** y pega tu clave de la API de Anthropic (se crea en platform.claude.com/settings/keys). La clave se guarda solo en tu navegador; nunca va al servidor ni a los estudiantes.
- Lo analizado automáticamente lleva **✨** y borde discontinuo: ábrelo y pulsa **✓ Correcto** o corrígelo. Las palabras analizadas a mano nunca se sobrescriben.
- Si analizas a mano una palabra que se repite en la frase, las demás apariciones reciben el mismo análisis (con ✨, editable).

## Archivos

```
server.js          servidor (sin dependencias)
public/index.html  Temper Board (también funciona solo, abriéndolo con doble clic, sin la clase en directo)
package.json
```
