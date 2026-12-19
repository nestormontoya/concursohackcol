# CARTAGO VIVA 360 IA

## Nuestro territorio, nuestro laboratorio de aprendizaje

**Propuesta para TutAIna Hackathon 2026 — Categoría Educación**  
**Proponente:** M.Sc. Néstor Fabio Montoya Palacios  
**Cartago, Valle del Cauca, Colombia**

## 1. Resumen ejecutivo

Cartago Viva 360 IA es una plataforma educativa y ciudadana que integra cartografía interactiva, inteligencia artificial geoespacial, información científica, visualización tridimensional y laboratorios virtuales. Su propósito es transformar Cartago y el norte del Valle del Cauca en un aula abierta, donde estudiantes, docentes y habitantes puedan comprender su territorio, investigar fenómenos naturales y fortalecer la cultura de prevención.

La plataforma permitirá explorar municipios, comunas, barrios, instituciones educativas, ríos y ecosistemas; consultar información sobre sismos, clima, inundaciones y fenómenos El Niño y La Niña; y convertir estos datos en experiencias de aprendizaje contextualizadas. La IA ayudará a interpretar información verificable, formular preguntas, generar actividades y orientar investigaciones, sin sustituir el pensamiento crítico ni las autoridades de gestión del riesgo.

## 2. Problema y justificación

La información territorial, meteorológica, sísmica y ambiental suele encontrarse dispersa en diferentes portales y documentos técnicos. Esto dificulta su comprensión por parte de estudiantes y ciudadanos. A su vez, la enseñanza de las ciencias y las matemáticas puede resultar desconectada de las situaciones cotidianas del entorno.

El proyecto busca cerrar esta brecha mediante una interfaz visual, accesible y pedagógica que articule conocimiento científico, datos públicos y problemas reales. Su pertinencia regional se fundamenta en la necesidad de comprender la dinámica de los ríos La Vieja y Cauca, la amenaza sísmica, la variabilidad climática y los desafíos ambientales, sin atribuir condiciones actuales de emergencia que no hayan sido verificadas.

## 3. Objetivos

### Objetivo general

Desarrollar una plataforma de inteligencia artificial geoespacial que fortalezca el aprendizaje científico, el conocimiento territorial y la cultura de prevención de los habitantes de Cartago y municipios vecinos.

### Objetivos específicos

- Integrar cartografía oficial y datos científicos con trazabilidad.
- Facilitar la comprensión de fenómenos sísmicos, hidrológicos y climáticos.
- Promover el aprendizaje STEM, el pensamiento crítico, la curiosidad, la creatividad y el trabajo colaborativo.
- Ofrecer laboratorios interactivos y actividades contextualizadas por nivel educativo.
- Democratizar el acceso a información territorial mediante lenguaje claro y accesibilidad digital.
- Impulsar la ciencia ciudadana y la participación de instituciones educativas.

## 4. Cobertura territorial

La cobertura inicial comprenderá Cartago, Ansermanuevo, Alcalá, Obando, Ulloa, Toro, La Victoria y La Unión, con posibilidad de incorporar Pereira, Quimbaya y otros municipios cercanos.

En Cartago se propone visualizar las siete comunas, barrios, corregimientos, veredas, vías, instituciones educativas, equipamientos, ríos, quebradas y zonas de interés ambiental. Los límites y nombres deberán verificarse contra cartografía oficial vigente. La aplicación permitirá navegar desde una vista nacional hasta el detalle local.

## 5. Experiencia de usuario y diseño visual

El mapa será el protagonista de la interfaz. Se propone una estética profesional, con tipografía legible, colores naturales, paneles claros, iconografía consistente, transiciones suaves y diseño adaptable a celulares, tabletas y computadores.

- Vista cartográfica 2D, satelital y relieve 3D cuando existan datos y licencias adecuados.
- Panel izquierdo de capas, buscador territorial y filtros temporales.
- Panel derecho de información contextual, gráficas y asistente IA.
- Leyendas, escalas, unidades, fecha de actualización y atribución de fuentes.
- Herramientas de medición de distancia, área, elevación y perfiles topográficos.
- Modo claro y oscuro, navegación por teclado y alternativas textuales al mapa.
- PWA con contenidos educativos descargables; los datos almacenados sin conexión deberán mostrar su antigüedad.

### Modos de uso

| Modo | Función |
|---|---|
| Educativo | Retos, tutor socrático, simulaciones y proyectos escolares |
| Ciudadano | Consulta territorial, información ambiental y recomendaciones oficiales |
| Científico | Series temporales, análisis espacial, estadísticas y exportación de datos |
| Docente | Diseño de actividades, rúbricas y proyectos interdisciplinarios |

## 6. Módulos funcionales

### 6.1. Atlas territorial interactivo

Capas activables de límites municipales, comunas, barrios, veredas, instituciones educativas, hidrografía, relieve, patrimonio, biodiversidad y amenazas documentadas. Al seleccionar una entidad se mostrará su ficha informativa, fuente, fecha y actividades relacionadas. Las capas inexistentes o no verificadas se identificarán como no disponibles.

### 6.2. Observatorio sísmico

- Catálogo de eventos georreferenciados, con fecha, magnitud, profundidad y fuente.
- Filtros por intervalo temporal, magnitud y distancia.
- Diferenciación entre magnitud, intensidad, epicentro e hipocentro.
- Visualización de fallas y geología únicamente a partir de cartografía disponible.
- Simulaciones de ondas P y S y respuesta idealizada de estructuras.
- Actividades sobre energía sísmica, propagación de ondas y prevención.

La energía radiada puede ilustrarse mediante la relación aproximada $\log_{10}(E/\mathrm{J})\approx 1.5M_w+4.8$. La distancia epicentral puede calcularse mediante la fórmula de Haversine. Estos modelos son educativos y no permiten predecir sismos ni daños específicos.

### 6.3. Observatorio climático y meteorológico

Visualización de temperatura, humedad, precipitación, viento, presión, radiación solar, nubosidad e índice UV, según disponibilidad. Comparación de municipios, series históricas, anomalías, acumulados y pronósticos claramente diferenciados de las observaciones.

Un laboratorio ENSO explicará El Niño y La Niña mediante anomalías de temperatura superficial del Pacífico, circulación atmosférica y posibles efectos regionales. No se asumirá que cada evento produce idénticas consecuencias locales. Los informes vigentes deberán consultarse en fuentes oficiales y mostrar fecha de emisión.

### 6.4. Observatorio de ríos e inundaciones

Exploración del río La Vieja, el río Cauca, sus cuencas y confluencia; estaciones hidroclimatológicas, niveles y precipitaciones cuando estén disponibles; y mapas oficiales de amenaza con su escala y vigencia.

Laboratorios de continuidad ($Q=Av$), hidrostática ($p=p_0+\rho gh$) y Bernoulli bajo sus hipótesis de aplicación. Una sección transversal hipotética permitirá modificar el nivel del agua y observar cambios en el área mojada. Una simulación territorial de inundación real requeriría modelos hidráulicos, topografía, condiciones de frontera y validación especializada; no se presentará una animación simplificada como pronóstico.

### 6.5. Gemelo digital educativo

Como fase posterior, incorporar terreno tridimensional, edificaciones disponibles, perfiles de elevación, medición de pendientes, recorridos virtuales y comparación temporal de imágenes. El alcance dependerá de la cobertura y licencias de los datos; no se promete una reconstrucción fotorrealista completa sin dichos insumos.

### 6.6. Biodiversidad y ambiente

Registro de observaciones de flora y fauna, identificación preliminar por imágenes mediante IA, fichas de especies, rutas ecológicas y proyectos de conservación. Las identificaciones deberán mostrar incertidumbre y permitir revisión humana. Se protegerán las ubicaciones sensibles de especies y menores de edad.

### 6.7. Historia, cultura y patrimonio

Recorridos por lugares históricos, arquitectura, bordados tradicionales, patrimonio religioso y cultural. Actividades de geometría, simetría, historia y emprendimiento. Las narraciones deberán apoyarse en fuentes verificables y distinguir reconstrucciones ilustrativas de documentos históricos.

### 6.8. Ciencia ciudadana e IoT

En una fase posterior, las instituciones educativas podrán construir estaciones experimentales con ESP32 o Arduino y sensores de temperatura, humedad, presión, lluvia y nivel de agua. Se registrarán unidades, calibración, ubicación general y calidad de las mediciones. Los datos escolares estarán diferenciados de los oficiales y no se usarán como alertas operativas.

## 7. VIVA IA: inteligencia artificial geoespacial

El asistente combinará un modelo multimodal con recuperación de documentos (RAG), herramientas de consulta geográfica y funciones de análisis de datos. Podrá activar capas, seleccionar municipios, generar gráficas, explicar fenómenos y diseñar actividades.

Ejemplos de consultas:

- Muéstrame las comunas de Cartago y las zonas de amenaza por inundación documentadas.
- Compara las precipitaciones disponibles de Alcalá y Cartago.
- Explícame cómo puede afectar El Niño al norte del Valle.
- Diseña una clase de física utilizando el río La Vieja.
- Muéstrame los sismos registrados cerca de Cartago durante un periodo seleccionado.
- Genera un proyecto STEM para grado décimo.

Cada respuesta factual deberá incluir fuentes, fecha, unidades y limitaciones. Si faltan datos, el asistente deberá reconocerlo. Las acciones sobre el mapa se realizarán mediante funciones validadas, no mediante coordenadas o resultados inventados. El tutor utilizará preguntas orientadoras y pistas progresivas antes de entregar soluciones completas.

## 8. Propuesta pedagógica

Se integrarán aprendizaje basado en proyectos, indagación científica, educación STEM, aprendizaje situado, evaluación formativa y trabajo colaborativo.

| Área | Aplicación |
|---|---|
| Física | Ondas, fluidos, energía, presión y movimiento |
| Matemáticas | Geometría, trigonometría, funciones, áreas y volúmenes |
| Estadística | Series temporales, dispersión, tendencias e incertidumbre |
| Biología | Ecosistemas y biodiversidad |
| Química | Calidad del agua y contaminación |
| Geografía | Cartografía, relieve y cuencas |
| Historia y sociales | Patrimonio, demografía y participación ciudadana |
| Programación | Python, análisis de datos y simulaciones |
| Tecnología | Sensores, IoT y prototipos |

### Reto insignia: ¿Cómo podemos contribuir a reducir el riesgo de inundaciones en Cartago?

1. Explorar las cuencas y mapas oficiales de amenaza.
2. Consultar registros de lluvia y niveles disponibles.
3. Formular hipótesis y analizar datos con matemáticas y Python.
4. Experimentar con un modelo de flujo y nivel de agua.
5. Diseñar un prototipo escolar de sensor con ESP32.
6. Contrastar resultados, identificar incertidumbres y formular propuestas.
7. Presentar conclusiones en equipo a la comunidad educativa.

## 9. Fuentes de información propuestas

| Fuente | Uso previsto |
|---|---|
| [Gobernación del Valle — servicio CARTAGO](https://infraestructura.valledelcauca.gov.co/server/rest/services/Hosted/CARTAGO/FeatureServer) | Cartografía municipal, comunas y barrios, según capas disponibles |
| [SGC](https://www.sgc.gov.co/) | Sismos y geología |
| [IDEAM](https://ideam.gov.co/) | Clima, hidrología y boletines ENSO |
| [CVC](https://www.cvc.gov.co/) | Información ambiental e hidroclimatológica |
| [Alcaldía de Cartago](https://www.cartago.gov.co/) | POT, gestión del riesgo y documentos locales |
| [IGAC](https://www.igac.gov.co/) | Cartografía y territorio |
| [DANE](https://www.dane.gov.co/) | Estadísticas y demografía |
| [Datos Abiertos Colombia](https://www.datos.gov.co/) | Conjuntos de datos públicos |
| [OpenStreetMap](https://www.openstreetmap.org/) | Cartografía base con atribución |
| [Open-Meteo](https://open-meteo.com/) | Datos meteorológicos complementarios |
| [NOAA](https://www.noaa.gov/) | Información ENSO |
| [Copernicus](https://www.copernicus.eu/) | Observación terrestre |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) | Anomalías térmicas |

Estos enlaces son puntos de partida, no integraciones comprobadas. Antes de utilizar cada fuente se verificará acceso, licencia, cobertura, actualización, metadatos, sistema de coordenadas y condiciones de uso. Se priorizarán las autoridades colombianas para alertas y recomendaciones locales.

## 10. Arquitectura tecnológica

| Componente | Tecnología propuesta |
|---|---|
| Interfaz | HTML, CSS, JavaScript/TypeScript, PWA |
| Cartografía | MapLibre GL JS, GeoJSON, Turf.js |
| Terreno y simulaciones | CesiumJS y Three.js |
| Backend | Python, FastAPI |
| Procesamiento | NumPy, SciPy, Pandas, GeoPandas, Shapely |
| Almacenamiento | PostgreSQL/PostGIS; archivos locales para el MVP |
| Gráficas | Plotly o Apache ECharts |
| Ecuaciones | MathJax o KaTeX |
| IA | Gemini u OpenAI mediante backend seguro, RAG y herramientas |

```mermaid
flowchart TD
 A[Estudiantes, docentes y ciudadanos] --> B[Interfaz web y mapa interactivo]
 B --> C[Motor geoespacial]
 B --> D[VIVA IA]
 B --> E[Laboratorios y retos STEM]
 C --> F[Backend y caché]
 D --> F
 E --> F
 F --> G[Fuentes oficiales y datos públicos]
 F --> H[Base documental y espacial]
```

La arquitectura separará presentación, adquisición de datos, análisis, IA y simulación. Las claves API permanecerán en el servidor. Se implementarán validación de entradas, control de errores, caché, límites de solicitudes y registros técnicos sin datos personales innecesarios.

## 11. MVP para la hackathon

El prototipo mínimo debe demostrar una experiencia completa y funcional, no una colección de pantallas inconclusas.

**Prioridad indispensable:** mapa real de Cartago y municipios vecinos; al menos una capa territorial oficial disponible; un conjunto de datos sísmicos o meteorológicos verificables; un laboratorio interactivo; y un asistente IA que responda con fuentes o reconozca la ausencia de información.

**Prioridad complementaria:** capas de amenaza documentadas, comparación climática, selección de comunas y retos educativos. Si falla una API, utilizar una copia previamente descargada con fecha y procedencia visibles. No simular datos en vivo.

| Tiempo estimado | Actividad |
|---|---|
| 2 h | Cartografía e interfaz |
| 2 h | Integración y validación de datos |
| 3 h | Observatorios y laboratorio |
| 2 h | Asistente IA |
| 1 h | Actividades educativas |
| 2 h | Pruebas, accesibilidad y presentación |

La distribución de doce horas es tentativa y debe ajustarse al tiempo restante, tamaño del equipo y reglas de la competencia, incluida la reutilización de software previo.

### Criterios de aceptación

- El mapa permite navegar, buscar y seleccionar entidades reales.
- Las capas muestran leyenda, procedencia y fecha cuando estén disponibles.
- Al menos un conjunto de datos reales puede filtrarse y graficarse.
- Un laboratorio responde a controles interactivos y explica sus hipótesis.
- El asistente cita documentos o indica que no dispone de evidencia suficiente.
- El flujo principal funciona en escritorio y celular sin errores críticos.
- No se confunden simulaciones, observaciones, pronósticos y alertas oficiales.

## 12. Impacto y evaluación

| Indicador | Método |
|---|---|
| Comprensión científica | Prueba antes y después |
| Conocimiento territorial | Retos cartográficos |
| Cultura de prevención | Cuestionarios de situaciones y recomendaciones oficiales |
| Pensamiento crítico | Rúbrica de interpretación de datos y fuentes |
| Trabajo colaborativo | Evaluación de proyectos en equipo |
| Utilidad ciudadana | Encuestas y pruebas de tareas |
| Accesibilidad | Pruebas en móviles y navegación por teclado |

Los resultados deberán medirse en un piloto con instituciones interesadas; no se afirmarán mejoras educativas sin evidencia. Se propone ofrecer acceso básico gratuito y buscar alianzas institucionales para sostenibilidad, mantenimiento y expansión.

## 13. Ética, privacidad y seguridad

La aplicación tendrá carácter educativo e informativo. No predice terremotos, no certifica la seguridad de inmuebles y no sustituye los organismos de emergencia. Las alertas oficiales se reproducirán con fuente, fecha y alcance, sin generar alertas propias a partir de respuestas de IA. Se minimizará la recolección de datos personales, especialmente de menores, y se evitará publicar ubicaciones privadas. Se respetarán las licencias cartográficas y la normativa colombiana de protección de datos aplicable.

## 14. Hoja de ruta posterior

- Fase 1: MVP, validación técnica y demostración.
- Fase 2: piloto educativo, evaluación y mejora de accesibilidad.
- Fase 3: ampliación de observatorios, cobertura municipal y laboratorios.
- Fase 4: red escolar de ciencia ciudadana e IoT.
- Fase 5: gemelo digital educativo y expansión a otros territorios.

## 15. Demostración ante el jurado

Abrir el mapa de Cartago, seleccionar una comuna, activar la hidrografía y consultar una fuente científica. Formular una pregunta a VIVA IA, visualizar una gráfica verificable, abrir un laboratorio de fluidos o sismos y generar un reto escolar contextualizado. Finalizar mostrando las fuentes y cómo un ciudadano puede distinguir información oficial de una simulación.

## 16. Discurso de presentación

> ¿Qué pasaría si convirtiéramos toda nuestra ciudad en un gran laboratorio de aprendizaje?
>
> Vivimos en una región donde comprender los sismos, las inundaciones y la variabilidad climática es importante para nuestra educación y nuestra comunidad. Sin embargo, buena parte de la información científica se encuentra dispersa y resulta difícil de interpretar.
>
> Por eso nace Cartago Viva 360 IA: una plataforma de inteligencia artificial geoespacial que integra mapas interactivos, información científica, simulaciones tridimensionales y experiencias educativas contextualizadas.
>
> Queremos que un estudiante aprenda física estudiando nuestros ríos, matemáticas analizando nuestras precipitaciones, biología explorando nuestra biodiversidad y programación construyendo soluciones para su comunidad.
>
> No queremos que la inteligencia artificial piense por nuestros estudiantes. Queremos que potencie su curiosidad, creatividad, pensamiento crítico y trabajo en equipo.
>
> Cartago Viva 360 IA: conocer nuestro territorio, aprender de él y transformarlo juntos.

## 17. Identidad del proyecto

**Nombre propuesto:** Cartago Viva 360 IA  
**Eslogan:** Conocer · Aprender · Prevenir · Transformar  
**Identidad visual:** montañas, ríos, sol y elementos cartográficos; verdes naturales, azules hídricos y tonos neutros de alto contraste.

## 18. Conclusión

Cartago Viva 360 IA aspira a unir educación, ciencia, tecnología y ciudadanía en torno al conocimiento del territorio. Su valor no radica únicamente en mostrar mapas, sino en transformar información verificable en oportunidades para aprender, investigar y participar responsablemente en la construcción de una comunidad mejor preparada.

**Nota de alcance:** esta es una propuesta conceptual y técnica, no una aplicación ya implementada. Las fuentes, reglas del concurso, disponibilidad de API y datos actuales deberán verificarse durante el desarrollo.
