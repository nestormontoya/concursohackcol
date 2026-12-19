# Manual del usuario — Cartago Viva 360 IA

*Nuestro territorio, nuestro laboratorio.*
Versión del 19 de diciembre de 2026. Este manual se actualiza a medida que se agregan funciones.

---

## 1. ¿Qué es?

Cartago Viva 360 IA es una aplicación web para **conocer el territorio de Cartago (Valle del Cauca)**, **aprender** sobre sismos, clima, El Niño, ríos y gestión del riesgo, y **prepararse** para una emergencia. Junta datos reales (USGS, NOAA, IDEAM, Open‑Meteo, OpenStreetMap, Gobernación del Valle) en un mapa y tiene un asistente de inteligencia artificial, **VIVA IA**, que explica con datos y sin inventar cifras.

Sirve a cuatro públicos, cada uno con su modo:

| Modo | Para quién | Qué encuentra |
|---|---|---|
| 🏘️ **Ciudadano** | Familias y comunidad | Mapa, indicadores del día, evacuación, avisar a la familia |
| 🎓 **Educativo** | Estudiantes | Cuaderno interactivo con teoría y simulaciones |
| 🔬 **Científico** | Estudiantes avanzados, universidad | Laboratorio de datos, estadística, modelos |
| 📋 **Docente** | Profesores | Semáforo del día, juegos, simulacros, secuencias, rúbrica |

> **Importante.** La aplicación **no predice sismos ni emite alertas oficiales**. Las rutas, probabilidades y simulaciones son estimaciones educativas. En una emergencia llame al **123**. Las alertas oficiales son del Servicio Geológico Colombiano y la UNGRD.

---

## 2. Cómo abrirla

### En internet (lo más fácil)

- **GitHub Pages:** https://nestormontoya.github.io/concursohackcol/
- **Hosting del profesor:** https://profenestor.com/cartagoviva/
- Códigos QR para abrirla con el celular: `docs/qr/qr_github.png` y `docs/qr/qr_hosting.png`.

### En un computador (copia local)

1. En la carpeta del proyecto haga doble clic en **`INICIAR_APP.bat`**. Se abre el navegador en **http://localhost:8001/** (deje abierta la ventana negra mientras usa la app).
2. O, desde una terminal en esa carpeta:
   ```powershell
   python -m http.server 8001 --bind 127.0.0.1
   ```
   y abra **http://localhost:8001/**.

Abrir `index.html` con doble clic **no funciona**: el navegador bloquea la lectura de los datos, los mapas y los módulos sin un servidor. Si lo hace, la app muestra un aviso con estas mismas instrucciones.

### En un celular o tablet

La aplicación **detecta sola** si se abre en un **celular**, una **tableta** o un **PC**, y si el sistema es **Android**, **iPhone/iPad** o **Windows**, y se ajusta: botones más grandes para el dedo, ventanas al alto que de verdad se ve y, en iPhone, sin el acercamiento automático al tocar un campo. Al girar el aparato vuelve a ajustarse. Un portátil con pantalla táctil se trata como PC.

- **Desplazarse:** todas las zonas largas se desplazan con el dedo, hacia arriba y abajo, sin mover el mapa de fondo. Las franjas que siguen hacia un lado (indicadores, índice de secciones, tablas) muestran un borde que se desvanece cuando hay más contenido; en el PC también se pueden arrastrar con el ratón. Al bajar mucho en una sección aparece **⇡ Arriba**.
- **Plegar paneles:** el tirador **▴** bajo la cabecera pliega la fila de modos y los indicadores (la cabecera queda en una línea y el mapa gana espacio); **▾** los vuelve a mostrar. El panel de abajo se pliega con **−** o tocando su **barrita gris**, y se agranda o achica arrastrándola. La app recuerda si dejó la cabecera plegada.
- **⌨️ Teclado** (solo en pantallas táctiles, junto a «Instalar app»): apaga el teclado del celular dentro de la app para tocar, desplazarse y mirar sin que tape la pantalla; tóquelo otra vez para escribir. Una página web no puede apagar el teclado de todo el celular: solo evita que aparezca en sus propios campos.

La aplicación se adapta a celulares, tablets y computadores. Para que funcionen el GPS, los sensores y la vibración, el navegador exige una conexión segura (**https**) o `localhost`. Ábrala desde su dirección publicada en https; si la abre con la IP del computador (`http://192.168…`), esas funciones no estarán disponibles y la aplicación lo indicará.

### Instalarla y usarla sin internet

- **📲 Instalar app:** en el celular aparece el botón **📲 Instalar app** bajo los indicadores (también está en el menú ⋯ → «Instalar en el celular o PC»). Abre una ventana con el camino de cada equipo:
  - **Android, o PC con Chrome o Edge:** botón **⬇️ Instalar ahora**; si no aparece el aviso, menú **⋮** del navegador → «Instalar aplicación».
  - **iPhone o iPad:** en **Safari**, botón **Compartir** ⬆︎ → «**Agregar a inicio**» → «Agregar».
  - **Descargas:** la **APK firmada para Android** (al abrirla, Android pide permitir «instalar apps de esta fuente») y, en el hosting, el **instalador** y la **versión portable para Windows** (si aparece «Windows protegió su PC»: «Más información» → «Ejecutar de todas formas»).
  - **En el PC:** un código QR para abrirla en el celular.

  Queda con su propio icono, se abre a pantalla completa y, tras la primera visita, funciona sin señal. El botón se puede ocultar con ✕ (vuelve a la semana).
- **Menú ⋯ → Este dispositivo:** brújula hacia el punto de encuentro, pantalla siempre encendida durante un simulacro, vibración, compartir y el estado de la batería y de la conexión.
- **📥 Descargar para usar sin internet** (menú ⋯ → Este dispositivo, o el último paso de Ayuda): guarda en el aparato el mapa, las librerías, las teselas de Cartago y los datos (unos **39 MB**, 1012 archivos). Pide confirmación, muestra una barra de progreso y se puede cancelar y continuar después. Hágalo **antes** de una emergencia, con wifi: durante un desastre puede no haber red para descargar nada. Al terminar dice «Disponible sin conexión ✓» con la fecha.
- **Mapa sin conexión automático:** si se cae la red (o el wifi no tiene salida a internet), el mapa cambia solo a la base **🛟 Sin conexión** de Cartago (imagen Sentinel‑2 con calles, barrios y ríos) y aparece la franja «🛟 Sin internet: mapa local de Cartago». Al volver la red, regresa el mapa anterior. El relieve, Pangea y el Laboratorio 3D usan primero las copias guardadas en el proyecto.
- Sin internet siguen funcionando el mapa local, las simulaciones, los juegos, SeñaSegura y los datos guardados. **VIVA IA, los sismos del día y el pronóstico del tiempo necesitan conexión.**
- Para borrar lo guardado: menú ⋯ → Recursos del celular → **Borrar caché**.

### Primera vez

- Pulse **▶ Recorrido** en la cabecera para ver una visita guiada.
- Pulse **Ayuda** (o la tecla **?**) cuando tenga dudas.
- Pulse **🏠 Inicio** para volver a la vista inicial de Cartago.

---

## 3. La pantalla principal

| Zona | Qué hay |
|---|---|
| **Cabecera** | Nombre, selector de modo (Ciudadano, Educativo, Científico, Docente) y botones: 💬 Avisar, Ayuda, 🤟 SeñaSegura, 🔔 Avisos, ⛰️ Riesgos, 🧊 3D, 👤 Mi perfil, 🏠 Inicio, ▶ Recorrido, 🎬 Video, ⚙️ IA. En pantallas pequeñas varios pasan al menú **⋯** |
| **Indicadores** (arriba) | Tarjetas de sismos, El Niño (ONI), clima de hoy y caudal de los ríos. Se pueden arrastrar y plegar |
| **Mapa 3D** (centro) | Cartago y el norte del Valle. Arrastre para mover, rueda o pellizco para acercar, clic derecho o dos dedos para girar e inclinar |
| **Panel de capas** (izquierda) | Encender o apagar comunas, barrios, colegios, ríos, reservas, sismos y más |
| **Panel derecho** | Pestañas con el chat de VIVA IA, gráficas, ciencia y el simulador de evacuación |

### Cómo leer las etiquetas de color

Cada cifra dice de dónde viene:

| Etiqueta | Significa |
|---|---|
| **Observado** | Medido por una institución (USGS, NOAA, cartografía oficial) |
| **Pronóstico** | Predicción del tiempo de Open‑Meteo |
| **Modelo** | Calculado por un modelo (por ejemplo, el caudal de GloFAS) |
| **Simulación educativa** | Hecho por la aplicación para aprender; no es un dato real |

---

## 4. Modo Ciudadano

### 4.1 Explorar el mapa

1. En el panel **Capas**, marque lo que quiere ver: comunas, barrios, colegios, ríos, sismos…
2. Pase el cursor (o toque en el celular) sobre una zona para ver su información: nombre, población, comuna.
3. Cambie el mapa base con el botón **Satélite** (abajo a la derecha): vías, satélite, híbrido, etc.

### 4.2 Sismos

- Los sismos de magnitud 4 o más, a 200 km de Cartago desde 1970 (catálogo del USGS), aparecen como círculos y como **columnas 3D** cuya altura indica la energía.
- Use los filtros de **magnitud**, **distancia** y **años**. Si lleva el filtro de años hacia el futuro (hasta 2050), la tarjeta muestra la **probabilidad de que ocurra al menos un sismo** en ese plazo, calculada con el modelo de Poisson. Es una estimación educativa, no un pronóstico.
- **▶ Reproducir 1970 → hoy** anima la historia sísmica año por año.
- Elija un sismo y pulse **🌊 Simular ondas** para ver cómo llegan las ondas P y S a Cartago.

### 4.3 VIVA IA

1. La primera vez pulse **⚙️ IA** y pegue su **clave gratuita**. Puede elegir entre seis proveedores gratuitos: **Google AI Studio** (por defecto), Groq, Mistral, OpenRouter, Cerebras y Hugging Face; elegir el modelo, **probar** cada clave y guardar **varias claves del mismo proveedor**, que se turnan si una se agota. Las claves se guardan **solo en su navegador** (se ven solo sus últimos 4 caracteres); nunca se suben a internet ni al código.
2. Escriba su pregunta en el chat. Ejemplos:
   - «¿Por qué tiembla tanto en Cartago?»
   - «¿Cuál fue el sismo más fuerte cerca de aquí?»
   - «¿Estamos en El Niño o en La Niña?»
   - «Muéstrame los colegios de la comuna 3.»
3. VIVA IA responde con datos de la aplicación, puede **mover el mapa** y adapta su lenguaje al modo en que esté.
4. Si la respuesta es larga, ábrala en la **ventana grande de lectura**.

**VIVA flotante en todos los módulos.** El botón redondo con la montaña sonriente (abajo a la derecha) abre a VIVA encima de cualquier módulo: Educativo, Científico, Docente, SeñaSegura, Riesgos, 3D… Se puede **arrastrar** por la cabecera, cambiar de tamaño por la esquina y devolver a su sitio con doble clic. Conoce toda la aplicación (su manual, su teoría y sus secciones) y ofrece **📖 Abrir esta sección**. Sin clave responde en *modo local* con ese conocimiento; con clave, usa la IA. Tiene lectura en voz alta, micrófono, copiar y exportar la conversación. Si aún no tiene clave, su tarjeta **«Conecta la IA gratis en 3 pasos»** lo guía.

### 4.4 Simulador de evacuación

1. En el panel derecho abra **Simulador de evacuación**.
2. Elija el punto de partida: **📡 Mi ubicación real**, **👆 Tocar en el mapa**, o un lugar de **Mi perfil** (casa, trabajo, colegio).
3. Elija el medio: a pie, bicicleta, moto o carro.
4. Pulse **🚨 Iniciar simulacro**. Verá la ruta hasta el sitio seguro, el recorrido animado y el **tiempo estimado** con su rango (P10–P50–P90), que considera congestión, semáforos apagados y calles obstruidas.
5. La ruta respeta el **sentido de las vías** (no va en contravía).

**📡 Mi ubicación real usa el GPS del celular**, no un punto fijo. La primera lectura suele venir del Wi‑Fi o de la red, con cientos de metros de error, así que la app escucha el GPS hasta 12 segundos y se queda con la lectura **más precisa** (se detiene antes si llega a ± 20 m). Al terminar dice la precisión, por ejemplo «± 15 m», y dibuja el punto azul con su círculo de precisión. Si la precisión es peor que ± 100 m, pide activar la «Ubicación precisa» del celular. Si el permiso está bloqueado, explica cómo activarlo (candado 🔒 junto a la dirección → Permisos → Ubicación). El GPS solo funciona con **https** (enlace de GitHub Pages o profenestor.com) o con la app instalada.

**🧭 Guiarme en vivo** sigue tu posición mientras caminas, da las indicaciones y recalcula si te sales de la ruta. Además aprovecha los sensores del celular, y lo muestra en una franja abajo («📡 ± 8 m · 🚶 Caminando · 120 pasos · 🧭 45°»):
- el **acelerómetro** cuenta los pasos y dice si estás caminando o quieto;
- la **brújula** gira el mapa hacia donde miras cuando el GPS no da dirección (al estar quieto o caminar despacio);
- la **vibración** marca el inicio, cada indicación y la llegada, y la pantalla se mantiene encendida.

En iPhone la app pide permiso para los sensores la primera vez. La ubicación y los sensores solo se usan en el aparato: no se guardan ni se envían.

### 4.5 Avisar a mi familia (💬 Avisar)

1. Pulse **💬 Avisar** en la cabecera.
2. **Un toque:** *Estoy bien*, *Necesito ayuda* o *Voy al punto de encuentro*. Arma el mensaje con la hora y, si autorizó el GPS, su barrio, su comuna y enlaces de Google Maps y OpenStreetMap, y abre WhatsApp en el chat de su contacto ⭐ favorito (o le deja elegir el chat o grupo).
3. **🖼️ Tarjeta‑imagen:** crea una imagen con su estado y un mini mapa de su barrio. En el celular se comparte directo a WhatsApp con el texto; en el PC se copia o se descarga para adjuntarla.
4. Elija la **situación** (sismo, inundación, deslizamiento, vendaval, evacuación del colegio, simulacro) y **a quién** escribe (familia, acudientes, vecinos). También puede pedirle a VIVA IA que lo redacte: **su ubicación nunca se envía a la IA**.
5. Revise la **vista previa**, igual a un chat de WhatsApp.
6. **Varias personas:** «Enviar a todos» abre los chats uno por uno.
7. **Sin señal:** el mensaje queda listo y WhatsApp lo envía cuando vuelva; también puede usar **SMS**, **Telegram**, copiarlo o llamar al **123**.

WhatsApp no permite envíos masivos ni automáticos sin un servidor: la aplicación **nunca envía mensajes sola**; usted siempre toca *Enviar*. Los contactos y las plantillas se guardan solo en su navegador.

### 4.6 Mi perfil (👤)

Guarde sus lugares (residencia, trabajo, estudio) y su familia. Puede escribir direcciones colombianas como «Cra 6 # 13-50»: se ubican **en su propio dispositivo** con el callejero de OpenStreetMap, sin enviarlas a ningún servicio. Todo queda solo en su navegador.

### 4.7 Centro de avisos (🔔 Avisos)

- **Sismos publicados** por el Servicio Geológico Colombiano (SGC) y, como respaldo, por el USGS, sin duplicados. Siempre se indica la fuente y la antigüedad del dato.
- Cada sismo se clasifica por **alcance** (cerca de Cartago ≤ 100 km, región ≤ 300 km, Colombia, global M ≥ 6,5) y por **nivel** (Informativo, Advertencia, Crítico), con color, forma y texto. La regla es de la app: por magnitud y distancia; **no estima sacudida ni daños**.
- **Clima:** pronóstico de Open‑Meteo para Cartago (calor, lluvia, rayos UV, ráfagas), separado de los sismos y con enlace al IDEAM.
- **Ver en el mapa** lleva al epicentro. **Configuración:** umbral de magnitud, sonido, vibración y notificaciones.
- Sin internet muestra los últimos datos guardados y lo dice.
- **No es una alerta oficial.** Las alertas oficiales las emiten el SGC, la UNGRD y el Consejo Municipal de Gestión del Riesgo.

### 4.8 Riesgos (⛰️ Riesgos)

Tres amenazas de Cartago, cada una con teoría, simulación y actividades:

| Amenaza | Modelo | Ejemplo |
|---|---|---|
| **Deslizamientos** | Talud infinito: factor de seguridad FS según pendiente, cohesión y suelo saturado | con 30° de pendiente y c′ = 8 kPa, FS ≈ 1,32 seco y ≈ 0,81 saturado (< 1: se desliza) |
| **Inundaciones** | Ecuación de Manning con el caudal de GloFAS | 261 m³/s → profundidad ≈ 2,85 m en el cauce modelo |
| **Vendavales** | Presión del viento q = ½ ρ v² | 90 km/h → q ≈ 344 Pa sobre un techo |

Los resultados son **educativos**: los parámetros son representativos, no un estudio de un sitio real.

### 4.9 Laboratorio 3D (🧊 3D)

- **Sismos bajo nuestros pies:** los hipocentros reales del USGS en una caja 3D bajo el relieve real de la región, con tamaño según la magnitud y color según la profundidad. Filtros de magnitud y años, animación 1973 → hoy, vista **Corte O–E** para ver los focos hundiéndose hacia el oriente, y la **placa de Nazca** ajustada a esos datos (buzamiento ≈ 25°). Toque una esfera para ver su ficha. La profundidad puede exagerarse (×1, ×1,5, ×3) y siempre se rotula.
- **La Tierra en corte:** se abre una cuña del planeta (corteza, manto, núcleo externo e interno) y viajan las ondas **P y S**, con sus **zonas de sombra** calculadas.

### 4.10 Temas de color

Menú **⋯ → Este dispositivo → 🎨 Apariencia** (o **Alt+T** para cambiar de tema):
- **Tema:** **🌙 Oscuro** (por defecto), **☀️ Claro**, **◐ Alto contraste** (para baja visión) y **🖥️ Automático** (sigue el modo claro u oscuro del sistema). Al pasar el cursor por una tarjeta se ve en vivo; con un clic queda elegido.
- **Tamaño de letra de los paneles:** A− / A / A+ (100, 112 y 125 %).
- **Comodidad:** «Reducir movimiento» (detiene animaciones decorativas) y «Más contraste en los textos».
- **↺ Restablecer apariencia** vuelve a lo de fábrica.

La elección se recuerda en el dispositivo. El mapa y las escenas 3D se mantienen oscuros.

### 4.11 Volver al inicio (⌂ Inicio)

Si una ventana tapa la pantalla principal (una alerta, el Laboratorio 3D, Riesgos, la Ayuda…), aparece abajo a la izquierda el botón **⌂ Inicio**: cierra lo que esté abierto y vuelve al mapa en modo Ciudadano. Atajo: **Alt+Inicio**.

### 4.12 Rótulos en las ilustraciones

Las ilustraciones del modo Educativo llevan marcadores numerados con su leyenda (por ejemplo, «Foco y ondas sísmicas»). Pase el cursor o toque un número para leer qué señala.

---

## 5. Modo Educativo 🎓

Un cuaderno interactivo para estudiantes que empiezan de cero. Tiene 10 secciones: **Inicio, Presión, Vientos, Nubes, Lluvias, Climas, El Niño, Placas, Sismos y Fuentes**. Use la barra de arriba para saltar a una sección.

### Cómo está organizada cada sección
| Bloque | Qué hacer |
|---|---|
| 🏠 **Piénsalo así** | Comparaciones con cosas de la casa: una olla hirviendo, una galleta que se agrieta, el espejo empañado del baño |
| 💡 **Idea clave** | Frases cortas. Las **palabras nuevas** están resaltadas: tóquelas y aparece su significado |
| 🎬 **Simulación** | Pulse ▶ para animar, ⏸ para pausar, ↺ para reiniciar; mueva los deslizadores y lea los valores en vivo |
| 📖 **Para entender mejor** | La teoría, en tarjetas |
| ✋ **Ahora tú** | Actividades: **ordenar** arrastrando (en el celular, arrastre desde el asa ⠿ o use las flechas ↑↓), **verdadero o falso**, y **tarjetas que se voltean** al tocarlas |
| 🤔 **¿Sabías que…?** y pregunta rápida | Para comprobar lo aprendido |
| 🔭 **Para ir más allá** | Ábralo si quiere ver las fórmulas y las gráficas |
| ✅ **Lo que aprendí** | Resumen de 3 a 5 ideas |

### Las simulaciones
- **Placas:** una maqueta en corte donde la placa de Nazca se hunde bajo los Andes, el magma sube al Nevado del Ruiz y la tensión se acumula hasta producir un sismo. Puede mostrar u ocultar capas y cambiar la velocidad.
- **Sismos:** las ondas P y S viajan del foco a una casa, y un **sismógrafo de tambor** las registra. Debajo aparece una figura en detalle del sismógrafo.
- **Vientos:** el valle del Cauca de día (brisa de valle) y de noche (brisa de montaña), con anemómetro y veleta. Pulse «Animar el día».
- **Nubes:** «¿por qué se empaña el espejo del baño?». Abra la ducha y vea cómo el vapor se condensa cuando el vidrio está más frío que el punto de rocío.
- **Climas:** un caminante sube la montaña por los pisos térmicos mientras un termómetro baja. Compare lugares reales.
- **Lluvias y El Niño:** el ciclo del agua y las temporadas de lluvia de Cartago con datos del IDEAM, y el océano Pacífico en El Niño y La Niña.

### Figuras en detalle
En **Sismos**, **Placas** y **Lluvias** aparece una figura de instrumento de laboratorio dibujada en perspectiva:
- **Sismógrafo de tambor:** arrastre sobre la figura (o use el deslizador y las flechas del teclado) para cambiar la distancia al sismo; la plumilla marca la llegada de la onda P (azul) y de la S (rojo) y abajo se leen los tiempos.
- **Subducción frente a Colombia:** gire el volante arrastrando para avanzar el tiempo; la placa de Nazca avanza unos 5,5 cm por año y se leen los años y los kilómetros recorridos.
- **Banco del ciclo del agua:** suba la temperatura de la lámpara y vea el vapor condensarse y llenar el pluviómetro (demostración cualitativa).

Al final, el **Reto final** de 6 preguntas guarda su mejor puntaje en el navegador.

---

## 6. Modo Científico 🔬

Laboratorio de datos reales en 15 secciones: tablero en vivo, deriva continental, tectónica de placas (corte de la subducción bajo el Eje Cafetero), tipos de sismos, estadística sísmica (Gutenberg‑Richter, magnitud de completitud, Poisson), El Niño‑Oscilación del Sur, fenómenos climáticos, galería de gráficas y fuentes.

### De Pangea a hoy: el globo 3D (sección «Deriva continental»)
- Un **globo terrestre en 3D** muestra cómo se movieron los continentes en los últimos **250 millones de años**, cada 10 millones de años. Las costas y los límites de placa salen de un modelo científico de reconstrucción (GPlates, Müller et al. 2019, licencia CC BY 4.0); por eso la etiqueta dice *Modelo*.
- **Arrastrar** gira el globo; la **rueda o el pellizco** acercan. El botón **▶/⏸** anima de 250 millones de años a hoy (unos 21 s) y tiene 4 velocidades.
- La **línea de tiempo** muestra los periodos geológicos con sus colores oficiales. Los **rombos** saltan a eventos: apertura del Atlántico, separación de la India, el asteroide de Chicxulub, choque India–Asia, hielo en la Antártida e istmo de Panamá.
- **Ir a Colombia** gira la cámara hasta el punto de Colombia en esa época. Las lecturas muestran la latitud antigua de Colombia y la separación entre Brasil y África.
- Cartago está sobre un terreno que se unió al continente después: antes de unos 100 millones de años el modelo dice «aún no existe».
- Botones de capas: límites de placa (subducción, dorsal, transformante, rift), continentes coloreados, rótulos, fósiles y rocas de Wegener, glaciaciones y giro automático. **Mapa plano** cambia a un mapa rectangular.
- Los climas y los casquetes de hielo son **ilustrativos**. Sin WebGL o sin internet aparece un esquema plano más sencillo.

### Mapa de Colombia (sección «Tectónica»)

Mapa interactivo con **relieve real** y fondo marino, departamentos, ríos principales, cordilleras, la **fosa de Colombia**, la flecha de convergencia de la placa de Nazca (≈ 5–6 cm/año, aproximado), **13 volcanes activos** y **5724 sismos** reales del USGS (M ≥ 4 desde 1990) coloreados por profundidad. Se acerca y se mueve como cualquier mapa; al tocar un sismo o un volcán aparece su ficha. Funciona sin internet.

### Plano estilo GeoGebra
- Rueda del ratón o pellizco: acercar o alejar.
- Arrastrar: mover el plano. Los puntos de colores se pueden arrastrar.
- Panel plegable: escala logarítmica, estilos de línea y **descargar PNG**.

### Laboratorio Python 🐍
- Las celdas ejecutan **Python real dentro del navegador** (numpy, scipy, sympy, pandas, matplotlib) con los datos de la aplicación.
- Nada se descarga hasta pulsar **Ejecutar**; antes se avisa el tamaño de la descarga. La primera ejecución tarda unos segundos.

### Pronósticos con incertidumbre (sección 10)
Lo del ONI está rotulado **«Pronóstico (modelo)»** y el conteo de sismos **«Modelo»**: nada de esto es una alerta.
- **El Niño / La Niña (ONI):** elija cuántas temporadas pronosticar (1 a 9). La línea es el pronóstico y las bandas sombreadas el rango probable (80 % y 95 %). La tabla da, por temporada, la probabilidad de que el ONI quede en +0,5 °C o más (condición de El Niño) o en −0,5 °C o menos (La Niña). Un episodio oficial exige cinco temporadas seguidas en esa condición. En **Validación con el pasado** se ve qué tan bien habría acertado el modelo desde el año 2000, comparado con repetir el último valor.
- **Cartago frente a lo normal:** el pronóstico de 7 días comparado con los promedios de lluvia y temperatura del IDEAM.
- **Conteo esperado de sismos (modelo de Poisson):** cuántos sismos de la magnitud que usted elija (desde la magnitud de completitud del catálogo) se esperarían en el plazo elegido, con su intervalo de predicción del 95 %. Es una estimación estadística, **no una predicción**. La casilla **Quitar réplicas** (activa por defecto) descarta los sismos que son réplicas de uno mayor.

### Inferencia estadística (sección 11)
Cuatro análisis con datos reales: bootstrap del valor *b* de Gutenberg‑Richter, «¿hay más sismos en años de El Niño?» (prueba de permutación), temperatura frente a altitud (regresión con R²) y «¿los sismos llegan al azar?» (prueba KS). Cada uno trae un recuadro **Qué dice / Qué NO dice** para interpretar bien el resultado.

### Modelos explicados (sección 12)
Seis fichas: Gutenberg‑Richter, Poisson, ondas P y S, temperatura‑altitud, El Niño con modelo AR y movilidad de evacuación. Cada una muestra supuestos, ecuación, unidades, cuándo sirve y sus límites. Incluye una calculadora: escriba la diferencia S − P en segundos y obtenga la distancia al foco.

### Simulación (sección 13)
- **Monte Carlo:** pulse **Simular** y observe cómo tres corridas al azar se acercan al valor teórico a medida que crece el número de historias (ley de los grandes números).
- **Edificio en resonancia:** mueva el **periodo del edificio** (más pisos, periodo más largo), el **amortiguamiento** y la **aceleración del suelo**, y elija **roca**, **suelo firme** o **suelo blando**. Cuando el periodo del edificio se parece al del suelo, el edificio se sacude mucho más: eso es la resonancia. Debajo se ven en vivo la sacudida del suelo y la del techo, y el espectro de respuesta. El sismo es sintético y la deformación está exagerada para verla.

### Datos reales (sección 14)
Tablas de sismos, ONI y normales de Cartago con **búsqueda**, **descarga CSV**, fuente y licencia. El botón **Consultar el USGS en vivo** trae los sismos más recientes de la región; si no hay internet, lo avisa.

---

## 7. Modo Docente 📋

| Herramienta | Uso |
|---|---|
| **Semáforo del día** | Resume calor, radiación UV, lluvia, El Niño y sismos recientes, con recomendaciones para la jornada |
| **Juegos del saber** | Ruleta (1 a 4 equipos), Ahorcado del territorio, Escalera del saber, Examen tipo ICFES, y los arcade *Laberinto de Cartago* y *Brigada de rescate* |
| **Simulacro** | Cronómetro y registro de tiempos de evacuación, con estadísticas |
| **Secuencias didácticas** | Planes de clase listos |
| **Rúbrica** | Calificación con niveles Superior, Alto, Básico y Bajo |
| **Reto final** | Prueba corta para cerrar la clase |

### Cómo se juega (todos los juegos)
Todos los juegos (Ruleta del saber, Ahorcado del territorio, Escalera del saber, *Laberinto de Cartago* y *Brigada de rescate*) comparten estas reglas:
- **Niveles de dificultad:** 🌱 Fácil, 🌿 Medio, 🌳 Difícil o 🎲 Mixto. El nivel elige las preguntas del banco y pesa en el **puntaje** (no en la nota).
- **La pregunta sale en una ventana** que se puede **▾ Plegar** para ver el tablero y **▴ Mostrar** para recuperarla (también con **Esc**). Se responde tocando o con las teclas **1–4** o **A–D**. El botón **🗣️** lee la pregunta y las opciones en voz alta.
- **Retroalimentación al instante:** «✅ Correcto» o «❌ Incorrecto» con color, ícono y texto, la **respuesta correcta** («✔️ Respuesta correcta: B…») y la explicación del banco.
- **Audio** generado por el navegador (sin archivos): acierto, error, clic, tic del reloj y fanfarria final. Se apaga o enciende con **🔊/🔇**.
- **Sin repeticiones:** en una partida no se repite ninguna pregunta y las opciones se mezclan.
- **Calificación final:** nota de **0,0 a 5,0** (5 × aciertos ÷ total, con un decimal), desempeño con la escala institucional (**Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo menos de 3,0**), estrellas, aciertos, puntaje, tiempo y **temas para repasar** (los de menos del 60 %). Guarda el **récord** de cada juego y nivel («🏅 ¡Nuevo récord!»).
- **Al terminar:** 🔁 Jugar otra vez, 🎚️ Cambiar dificultad, ⬅️ Volver a los juegos, imprimir o descargar el **diploma**.

Ejemplo: 7 aciertos de 10 → 5 × 7 ÷ 10 = **3,5 (Básico)**.

### Cómo jugar la Ruleta del saber
1. Elija número de equipos, temas y dificultad.
2. Gire la ruleta; el equipo responde la pregunta.
3. Use los comodines (50/50 y pista) con cuidado: las rachas dan puntos extra.
4. Al final verá la tarjeta de resultado y el **diploma** con la nota de 0 a 5.

Los juegos piden un **alias**, no el nombre del estudiante.

### Examen tipo ICFES 🧪
Se abre desde **Docente → 🧰 Taller de materiales → 🧪 Examen tipo ICFES**, desde **Juegos y evaluación**, o pidiéndoselo a VIVA («Crea un examen tipo ICFES de 20 preguntas sobre El Niño»).

**1. Configurar (docente):**
- título, institución o curso, temas (7) y **cantidad de preguntas** (5 a 60);
- los **tipos de pregunta** que quiera (abajo);
- **tiempo límite** con reloj (avisa al quedar el 10 %; al acabarse, el examen se entrega solo) e intentos permitidos;
- **escala de notas:** **mínima** (de fábrica **0**), **máxima** (de fábrica **5**), nota para aprobar (de fábrica 3,0) y decimales;
- orden aleatorio de preguntas y opciones, y retroalimentación **al final** o **al instante**;
- guardar, cargar y borrar configuraciones; vista previa con la clave; **Imprimir / PDF** del cuadernillo, la hoja de respuestas y la clave del docente en página aparte.

**2. Datos del estudiante:** nombre y apellidos, documento (opcional), grado, institución y fecha automática. **Se guardan solo en este aparato.**

**3. Seis tipos de pregunta, cada una con su competencia ICFES** (uso comprensivo del conocimiento científico, explicación de fenómenos e indagación):
1. Selección múltiple con contexto.
2. Verdadero o falso con justificación.
3. Emparejamiento (listas desplegables).
4. Ordenar una secuencia (arrastrar o botones ↑↓).
5. Lectura de gráfica (barras con datos del banco).
6. Respuesta numérica con unidad (margen de ± 2 %).

**4. Presentación:** una pregunta por pantalla, barra de progreso, mapa de preguntas (respondida, marcada, sin responder), «Marcar para revisar» y, antes de entregar, un resumen de lo que falta. Teclas: A–D o 1–4, V/F, flechas y M (marcar).

**5. Calificación:** nota = mínima + (máxima − mínima) × puntos ÷ puntos posibles. Emparejar y ordenar dan **puntaje parcial**. Ejemplo con escala 0–5: 9 puntos de 12 → 0 + 5 × 9 ÷ 12 = **3,75 → 3,8 (Básico, aprueba)**. Se ve la nota grande, el desempeño, barras por **competencia** y por **tema**, el tiempo y la revisión de cada pregunta con su explicación.

**6. Diploma o constancia:** si aprueba, **Diploma de mérito**; si no, **Constancia de participación** con los temas para repasar. Lleva nombre, grado, institución, fecha, nota, desempeño, competencias y un código de verificación. Se imprime en una página horizontal o se descarga en PNG.

**7. Registro del docente:** tabla de intentos, promedio, porcentaje de aprobados, la pregunta más difícil y **exportar CSV** (separado por «;», abre en Excel).

### Datos de hoy para abrir la clase
Tres tarjetas: el **último sismo** del catálogo, **el tiempo de hoy** en Cartago y el **último índice ONI** (El Niño / La Niña). Cada una trae una pregunta para abrir la clase y una respuesta plegable para el docente; se pueden proyectar. Si falta un dato, la tarjeta dice «Sin conexión».

### Guías de clase (Sismos, Placas tectónicas, Vientos, Lluvias, Climas)
Cada guía trae:
1. Los **aprendizajes del Plan de Área de Ciencias Naturales 2027** de la I.E. María Auxiliadora, citados textualmente con grado y período. Cuando un tema no aparece en el plan, la guía lo dice.
2. Pregunta para empezar e idea central.
3. Cómo explicarlo en el tablero, con comparaciones cotidianas e ilustraciones.
4. Ideas previas erróneas frecuentes y cómo corregirlas.
5. Un experimento casero barato (gelatina sísmica, nube en una botella, anemómetro casero…), con materiales, pasos y seguridad.
6. Secuencia de 55 minutos: inicio, desarrollo, cierre y ticket de salida.

Botones: **Proyectar**, **Imprimir guía**, **Taller de este tema** y **Compartir**.

### Modo proyector
Pulse **Proyectar** en una guía. Se abre a pantalla completa con letra grande y una ilustración por diapositiva.
- Avanzar o retroceder: flechas ← →, Re Pág / Av Pág, o deslizar el dedo en una pantalla táctil.
- **F**: pantalla completa. **Esc**: salir.

### Generador de actividades
1. Elija el tipo: **Taller**, **Sopa de letras** o **Crucigrama**.
2. Elija tema, nivel y número de preguntas (3 a 20).
3. La **semilla** (🎲) cambia las preguntas; la misma semilla repite exactamente la misma actividad, útil para tener varias versiones de un examen.
4. Revise la vista previa y pulse **Imprimir**. La **clave de respuestas sale en una página aparte**.
La línea de información avisa cuántas preguntas hay disponibles y cuántas páginas ocupará. Un taller de nivel básico con unas 6 preguntas cabe en una hoja.

### 🧰 Taller de materiales: crear talleres y exámenes (también con VIVA)

Es la primera sección del Modo Docente. Tiene cuatro botones grandes:

- **📝 Crear taller**: abre el generador de talleres. Se elige el **tema** (sismos, placas tectónicas, tiempo y clima, El Niño y el ONI, agua y ríos, gestión del riesgo, territorio de Cartago, vientos, lluvias, deslizamientos, inundaciones o vendavales), el **grado** (6.º a 11.º), la **duración**, la **profundidad de Webb** (DOK 1 a 4), el **número de actividades** (3 a 10), si se incluyen **datos reales de Cartago** y si se imprime la **clave del docente** en página aparte. El taller trae encabezado institucional con el nombre del estudiante en blanco, objetivo, competencias ICFES de Ciencias Naturales (uso comprensivo del conocimiento científico, explicación de fenómenos e indagación), saberes previos, lectura sobre Cartago, actividades variadas (selección múltiple con justificación, cálculo con los modelos de la app, análisis de gráfica, experimento casero seguro, trabajo con el mapa), autoevaluación y rúbrica con la escala institucional (Superior 4,6-5,0 · Alto 4,0-4,5 · Básico 3,0-3,9 · Bajo 1,0-2,9). Se puede **imprimir o guardar en PDF**, **copiar como texto** y **descargar en .html o .doc** (Word).
- **🧪 Examen tipo ICFES**: simulacro Saber 11 con varios tipos de pregunta, cantidad de preguntas, nota mínima y máxima configurables, datos del estudiante, calificación final y diploma o constancia.
- **📊 Registro de notas**: los resultados de los exámenes guardados en este dispositivo, con exportación CSV.
- **✨ Pedirle a VIVA**: VIVA entiende pedidos como «hazme un taller de sismos para noveno», «crea un examen tipo ICFES de 20 preguntas sobre El Niño» o «genera una evaluación de placas con nota sobre 5» y abre el generador ya configurado (tema, grado, cantidad de preguntas y escala de notas). Funciona sin clave de IA.

Con una clave de IA aparece **✨ Enriquecer con IA** en el generador de talleres: pide una lectura nueva y tres preguntas abiertas usando solo los datos del taller. Si la respuesta no es válida, se conserva el taller sin IA. Nunca se envían datos de estudiantes. Los cálculos usan valores ilustrativos de los modelos de la app: distancia con S − P (8,4 km/s), factor de seguridad de una ladera, caudal con Manning, presión del viento q = ½ρv² y promedio del ONI. Revise siempre el material antes de entregarlo.

---

## 7 bis. SeñaSegura 🤟 — inclusión de personas sordas

**Dónde está:** botón **🤟 SeñaSegura** de la cabecera; en pantallas pequeñas, dentro del menú **⋯**. La primera vez aparece una bienvenida con el logotipo (un sismograma que se convierte en dos manos abiertas); pulse **Empezar**.

Enseña prevención sísmica y seguridad vial **sin depender del sonido**. Tiene seis secciones (en el celular, en la barra inferior):

| Sección | Qué hace |
|---|---|
| **Lecciones** | Tarjetas visuales «¿Qué hacer si tiembla en carretera?» (7 pasos con pictogramas y fuente), el juego «¿Dónde me detengo?» y el **mapa de prevención vial** de Cartago: puentes vehiculares y peatonales, parques como espacios abiertos de referencia, ríos y perímetro urbano (datos de OpenStreetMap, cobertura incompleta). No marca taludes porque no hay datos oficiales, y lo dice. |
| **Simulacro** | Empieza con una alerta en vía y sigue con 5 decisiones con cronómetro e indicador de vibración. Al confirmar cada una aparece ✓ o ✗ con la explicación y su fuente; al final, una medalla. |
| **Auxilio** | Pictogramas («Soy sordo/a», «Necesito ayuda»…) que la app dice en voz alta y muestra en letra gigante. La voz del rescatista se convierte en texto. «Avisar a la familia» abre el Mensajero. SOS con la **palma abierta frente a la cámara** (se carga solo si usted lo pide). |
| **Alerta** | Alerta visual con niveles por color, forma y texto, ondas lentas, vibración y destellos seguros (máximo 3 por segundo). Modo vía («¡Deténgase en zona segura!») y modo edificio («Agáchate, cúbrete, sujétate»). Botones SOS, Compartir ubicación y «Ya pasó». |
| **Sismógrafo** | Usa el acelerómetro del celular (requiere https) o una sacudida simulada. |
| **Lectura fácil** | Explica un sismo en frases cortas con VIVA IA, o con un texto fijo si no hay clave. |

### Aprender jugando con Sami y Don Óscar

**Sami**, un joven sordo, y **Don Óscar**, rescatista vial con chaleco naranja, acompañan al estudiante en todo el módulo. Son personajes animados originales: respiran, parpadean, saludan, señalan, se agachan durante el sismo y celebran.

- **Historieta «Sami en la vía Cartago–Pereira»** (Lecciones): tiembla mientras Sami viaja en bus. El estudiante decide dónde detenerse y ve la consecuencia: el puente se agrieta, del talud caen rocas o la berma abierta es segura. Don Óscar explica por qué.
- **Juegos** (30 a 60 s, con puntos, estrellas y niveles): *Detente seguro* (arrastrar el carro a la zona segura), *Arma tu mochila* de emergencia, *Reflejos* (agáchate, cúbrete, sujétate cuando aparece la alerta) y *Memoria* de pictogramas. Los avisos siempre se ven; el sonido es opcional y empieza apagado.
- **Simulacro:** cronómetro, onda de vibración y tarjetas ilustradas («Bajo un puente vehicular» frente a «Zona abierta y plana»).
- **Laboratorio geotécnico:** mueva la lluvia y la pendiente de un talud y observe cómo cambia el **factor de seguridad** (modelo de talud infinito): Bajo si es 1,5 o más, Medio entre 1 y 1,5, Alto si es menor que 1. Es una simulación educativa.
- **Diccionario de emergencias:** palabras clave (sismo, derrumbe, punto seguro, auxilio…) en letra grande, leídas en voz alta y con vibración. El botón **Ver la seña oficial** lleva al INSOR: las señas se aprenden con intérpretes y con la comunidad sorda.

Ilustraciones: Msc. Néstor Fabio Montoya Palacios con Gemini (Google AI Studio).

La alerta también se activa en el **simulacro de evacuación** (casilla de alerta visual, escenario sismo) y con la sacudida simulada del sismógrafo; en esos casos lleva la banda «SIMULACRO».

**Límites importantes**
- Es **material educativo, no una alerta oficial**. El sistema oficial es el del SGC y la UNGRD. Emergencias: **123**.
- La app **no inventa señas** ni muestra un intérprete virtual. Las señas de la Lengua de Señas Colombiana deben aprenderse con intérpretes y con la comunidad sorda (INSOR: https://www.insor.gov.co/ · FENASCOL: https://fenascol.org.co/).
- Al cerrar SeñaSegura o cambiar de pestaña se apagan el sensor, el micrófono y la cámara.

---

## 8. Privacidad

- La aplicación **no tiene servidor propio ni cuentas**.
- Su ubicación, perfil, familia, clave de IA y resultados de juegos se guardan **solo en su navegador** (`localStorage`). Para borrarlos, borre los datos del sitio en su navegador.
- La ubicación **no se envía a la IA**.
- Los **datos del estudiante en el examen ICFES** (nombre, documento opcional, grado) y su registro de notas quedan **solo en el aparato donde se presentó**; el CSV lo descarga el docente.
- El **GPS, el acelerómetro y la brújula** se usan solo mientras se calcula o se sigue una ruta: no se guardan ni se envían.
- Ningún mensaje sale sin que usted pulse «Enviar».

---

## 9. Preguntas frecuentes

**El mapa sale en blanco.** Verifique la conexión a internet: los mapas base se descargan en línea. Si abrió `index.html` con doble clic, use el servidor local (sección 2).

**VIVA IA no responde.** Revise que haya pegado una clave válida en ⚙️ IA y que tenga internet.

**Una tarjeta dice «sin conexión».** El servicio en línea (por ejemplo, el clima) no respondió. La aplicación no inventa valores de relleno; vuelva a intentar más tarde.

**El GPS o los sensores no funcionan en el celular.** Deben usarse con https o localhost (sección 2) y aceptar el permiso que pide el navegador.

**¿Los datos son oficiales?** Sí, cuando la etiqueta dice *Observado*. Las simulaciones están marcadas como *Simulación educativa*.

---

## 10. Fuentes de los datos

| Dato | Fuente |
|---|---|
| Comunas, barrios, perímetro, reservas, equipamientos | Gobernación del Valle del Cauca |
| Calles, sentidos viales, colegios, ríos, municipios | © Colaboradores de OpenStreetMap (ODbL) |
| Sismos | USGS Earthquake Catalog |
| Índice ONI (El Niño / La Niña) | NOAA Climate Prediction Center |
| Pronóstico del tiempo | Open‑Meteo (CC BY 4.0) |
| Costas y límites de placa de hace 0–250 millones de años | Müller et al. (2019), EarthByte, vía GPlates Web Service (CC BY 4.0) |
| Puentes y espacios abiertos (SeñaSegura) | © Colaboradores de OpenStreetMap (ODbL) |
| Caudal de los ríos | Copernicus GloFAS vía Open‑Meteo |
| Normales de lluvia y temperatura | IDEAM |
| Rutas | OSRM sobre OpenStreetMap |
| Sismos publicados en Colombia (Centro de avisos) | Servicio Geológico Colombiano (SGC), vía el puente del profesor; respaldo USGS |
| Relieve y batimetría (mapa de Colombia, Lab 3D, base Relieve) | Mapzen Terrain Tiles en AWS Open Data (SRTM, GMTED2010, ETOPO1) |
| Departamentos de Colombia | geoBoundaries gbOpen (fuente IGAC), CC BY 4.0 |
| Ciudades | Natural Earth (dominio público) |
| Volcanes activos | Smithsonian GVP y SGC, contrastados con Wikidata (CC0) |
| Imagen satelital sin conexión | Sentinel‑2 cloudless 2016 de EOX (CC BY 4.0), con datos Copernicus |

## Créditos

Creado por **Msc. Néstor Fabio Montoya Palacios** y asistido por IA. El crédito aparece también al pie de la aplicación.
