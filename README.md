# cloud-diagram

Diagramas de arquitectura de Microsoft con **iconos oficiales, hechos trazables y
ejecucion local**. Incluye un plugin portable de Copilot y una CLI independiente.
No requiere IA, Azure, MCP, CDN ni un editor comercial para validar o generar
desde `architecture.json`.

Por cada solucion genera un unico HTML navegable y, por vista, SVG autonomo,
PNG y Excalidraw nativo editable. Todos usan la misma escena y relaciones.
No despliega infraestructura.

## Instalacion desde el repositorio

Requiere Node.js >=22.12 y npm. En PowerShell:

```powershell
npm ci --no-audit --no-fund
npm run build
node .\dist\cli.js --help
```

Las versiones son exactas, no `latest`. El lockfile fue preparado con el corte
`--before=2026-11-30` para evitar paquetes demasiado recientes. `.npmrc` omite las
URLs de tarballs resueltas: npm utiliza el registro autorizado de cada entorno.
No cambies el registro corporativo ni desactives sus controles de seguridad.
La instalacion necesita el registro o una cache npm previamente preparada; la
generacion posterior no necesita red. No es una promesa de compatibilidad con
cualquier politica corporativa ni una auditoria de todas las dependencias.

## Preparar los iconos una vez

Los ZIP oficiales y la cache **no se distribuyen como biblioteca de iconos**.
Revisa los terminos enlazados en `catalog\packs.json` y
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Puedes traer los archivos ZIP
oficiales por tu canal autorizado e importarlos sin conexion:

```powershell
node .\dist\cli.js icons import --pack azure --archive C:\icon-packs\Azure_Public_Service_Icons_V25.zip --cache .\.cache\icons
```

Desde el repositorio, el preparador opcional descarga las cuatro versiones
oficiales fijadas y verifica sus SHA-256 antes de utilizarlas:

```powershell
npm run assets:fetch
$packs = Get-Content .\catalog\packs.json -Raw | ConvertFrom-Json
foreach ($pack in $packs) {
  $archive = Join-Path .\.cache\downloads $pack.archive
  node .\dist\cli.js icons import --pack $pack.id --archive $archive --cache .\.cache\icons
  if ($LASTEXITCODE -ne 0) { throw "No se pudo importar $($pack.id)" }
}
node .\dist\cli.js icons status --cache .\.cache\icons
```

No se sigue silenciosamente un ZIP cambiado: una huella distinta bloquea la
importacion. `catalog\services.json` contiene los IDs exactos y aliases;
`catalog\icons.lock.json` registra la correspondencia, ruta y huella de cada
SVG original. Hay 45 correspondencias seleccionadas de Azure, Fabric, Entra y
Power Platform; **no** es un catalogo exhaustivo de Microsoft.
El preparador usa temporales exclusivos por ejecucion y no elimina un archivo
cuya creacion exclusiva haya fallado.

```powershell
node .\dist\cli.js catalog find "Azure SQL Database"
node .\dist\cli.js catalog list
```

Una correspondencia inexistente o ambigua debe resolverse antes de entregar.
No se sustituye un producto por un icono parecido, texto o forma generica.
Los simbolos neutrales identifican exclusivamente personas, aplicaciones
propias, sistemas externos, datos no asociados a un producto y resumenes.
Se preservan los bytes, colores y proporciones del arte oficial.

## Ejecutar el piloto offline

Con dependencias e iconos preparados:

```powershell
node .\dist\cli.js validate .\examples\private-web-pilot\architecture.json --icons .\.cache\icons --json
node .\dist\cli.js generate .\examples\private-web-pilot\architecture.json --out .\output\pilot-01 --icons .\.cache\icons --json
node .\dist\cli.js check .\output\pilot-01 --json
```

Abre `output\pilot-01\index.html` directamente en un navegador, incluso sin red.
El piloto distingue Application Gateway WAF, App Service, Azure SQL Database,
Private Endpoints y DNS, con tres vistas: solucion, entrada/DNS y datos.
Incluye:

| Archivo | Uso |
|---|---|
| `architecture.json` | Copia exacta de la fuente canonica |
| `index.html` | Todas las vistas, busqueda, inspector, rutas y descargas |
| `<vista>.svg` / `<vista>.png` | Imagenes autonomas y rasterizacion fiel |
| `<vista>.excalidraw` | Objetos, textos, iconos incrustados y flechas ancladas |
| `<vista>.scene.json` | Geometria y topologia compartidas para comprobacion |
| `manifest.json` | Huellas, procedencia y recibo de aceptacion local |

El HTML permite zoom, arrastre, ajuste, seleccion y foco, navegacion al detalle
de resumenes y trazado de rutas dirigidas. Atajos: `/` busca, `f` ajusta,
flechas desplazan, `[` / `]` cambian de vista y `Esc` limpia la seleccion.
Atras/Adelante restaura la vista y seleccion del enlace sin agregar entradas
al historial durante esa restauracion.
La leyenda muestra muestras de linea; los puentes significan cruce, no union.
El inspector conserva responsabilidad, propietario, producto y acceso publico.
Una URL en un titulo o revision es texto, no una dependencia externa.
Los IDs internos de Excalidraw separan componentes, limites, flechas y
decoraciones; `customData.semanticId` conserva el ID del modelo. No uses
el ID nativo como identificador de dominio.

Cada destino debe ser **nuevo**. Una carpeta existente se rechaza aunque
parezca incompleta: usa `pilot-02`, nunca regeneres encima de una copia retocada.
La publicacion se realiza solo despues de comprobar todos los formatos, con
el manifiesto al final. No se importan de vuelta cambios visuales de SVG o
Excalidraw; cambia el JSON y crea otra entrega.

```powershell
node .\dist\cli.js diff .\before.json .\after.json
```

Una edicion manual posterior invalida las huellas de esa copia, deliberadamente.
Conserva por separado la entrega aceptada y tu copia de trabajo.
La igualdad entre formatos y sus hashes no basta: `check` contrasta los textos,
productos y propietarios de la escena con el modelo canonico, ademas de la
contencion real de componentes y limites seleccionados segun su ascendencia.
Los limites intermedios omitidos de una vista no eliminan esa ascendencia.

## Del requisito al modelo: plugin portable

```powershell
copilot --plugin-dir . plugin list
copilot --plugin-dir .
```

`plugin.json` utiliza Agent Plugins 1.0. No se necesita modificar la configuracion
global. Las instrucciones tambien se pueden leer y usar fuera de Copilot:

- [azure-diagram](skills/azure-diagram/SKILL.md): interpretar texto/Markdown,
  aclarar decisiones materiales, citar hechos, construir el modelo y ejecutar
  la CLI hasta una entrega comprobada.
- [azure-diagram-review](skills/azure-diagram-review/SKILL.md): contrastar
  requisitos, modelo, limites, rutas, iconos, formatos y evidencia.
- [Contrato del modelo](skills/azure-diagram/references/model-contract.md) y
  [JSON Schema](schemas/architecture.schema.json): API editable y versionada.

La IA es opcional para redactar el JSON, no es parte del motor. El motor nunca
interpreta prosa ni decide servicios, topologias o valores faltantes.
Un requisito como "API privada con una base de datos" **no** autoriza elegir
App Service, APIM, SQL, una VNet o un mecanismo privado.

## Semantica y limites de confianza

El modelo expresa componentes, servicios, propietarios, limites administrativos,
red y seguridad, acceso publico/privado, persistencia, procesamiento,
integraciones, operaciones dirigidas, evidencia y vistas. Una referencia de
Microsoft orienta el diseno, pero no confirma que una solucion la implemente.
Las decisiones no resueltas bloquean la generacion.

Entre las reglas implementadas:

- Un Private Endpoint pertenece a su subnet y apunta a un recurso exacto.
  No coloca el PaaS en la VNet ni demuestra que su acceso publico este desactivado.
- La integracion **saliente** de App Service no representa entrada privada;
  su subnet se separa de la de Private Endpoints y cada relacion de integracion
  debe apuntar exactamente a `config.integrationSubnet`. La separacion tambien
  comprueba Private Endpoints contenidos en limites hijos de esa subnet.
- DNS enlaza una zona con una VNet como configuracion, no como salto HTTP.
  APIM declara modo y tier; no se deduce su inyeccion por decir "privado".
  APIM y AI Gateway no inyectados no pueden pertenecer a una VNet ni subnet.
- Los limites funcionales de Fabric no son subnets. Foundry resource y project
  son distintos. Un resumen enlaza miembros reales a su detalle, no inventa
  un salto de ejecucion.
- Los limites seleccionados para contener un componente deben formar una
  cadena de ancestros. Se rechazan ejes de contencion competidores aunque
  tengan distinta profundidad; usa vistas separadas.
- Cada operacion tiene iniciador y destino; leer de un almacen no invierte
  automaticamente la flecha. Una ruta debe ser conexa y dirigida; su primer
  punto debe estar en el borde del origen y el ultimo en el del destino.

Estas reglas son un subconjunto explicito, no una certificacion de seguridad,
red, disponibilidad, cumplimiento ni desplegabilidad de Azure. El catalogo y
los tiers soportados evolucionan; verifica la documentacion enlazada cuando
cambies productos o networking. La CLI no consulta una suscripcion real.
Los ejemplos son simulaciones confirmadas, no plantillas de produccion.

## Referencias y evaluacion reproducible

[docs\reference-matrix.json](docs/reference-matrix.json) enlaza las ocho
referencias y diez variantes positivas: Polyglot persistence, SRE, Protect APIs,
Modernize mainframe data, NetApp Object REST API, Enterprise BI con Fabric,
Foundry chat y AI Landing Zones Standalone / Platform Hub / AI Gateway + Hub.
Se agrega un flujo de investigacion orientado a eventos no usado como referencia.
No se afirma que estas simulaciones repliquen todas las capacidades de los
diagramas publicados.

```powershell
npm test
npm run examples:render -- .\output\matrix-01
npm run test:browser -- .\output\pilot-01 .\output\browser-01
node --import tsx .\scripts\native-editor-check.ts .\output\pilot-01\overview.excalidraw .\output\native-01
```

La matriz de regresion recibe JSON fijo: prueba el **motor**, no la habilidad de
interpretar requisitos. Las pruebas incluyen ambiguedad, iconos ausentes o
alterados, PaaS/subnets, APIM, DNS, rutas invertidas, texto largo, colisiones,
puntas PNG en cuatro direcciones, regeneracion y artefactos manipulados.

La evaluacion del **skill** esta separada: `evals\evals.json` define doce casos
pareados, con agentes nuevos con/sin skill, el mismo brief/schema/catalogo y
el validador real. Sus modelos y preguntas son salidas reales, no simulaciones
de puntuaciones. El aislamiento de entradas se impone por instrucciones, no
por un sandbox de archivos. Una corrida por brazo no mide variabilidad ni
eficacia general. No se inventan tiempos o tokens que el runtime no suministro.
Los briefs estructurados y el validador compartido hacen que algunas
comprobaciones no discriminen entre brazos.

```powershell
npm run eval:prepare -- .\skills\azure-diagram-workspace\iteration-nueva
# Ejecutar agentes independientes segun eval_metadata.json de cada caso.
npm run eval:grade -- .\skills\azure-diagram-workspace\iteration-nueva
```

`eval:prepare` congela el runtime de validacion. Las instrucciones de evaluacion
de [skill-creator](https://github.com/anthropics/skills/tree/main/skills/skill-creator)
describen las corridas pareadas y su visor estatico `eval-viewer\generate_review.py`.
El visor no es una dependencia del producto. La revision independiente de modelos
y la revision perceptual de imagenes no se sustituyen por un test de existencia
de archivos ni por la igualdad entre dos renderizadores.

El calificador compara tambien los flujos seleccionados en cada vista:
conservar una definicion global no compensa quitar su ruta interactiva.
Los briefs actuales explicitan esa seleccion por vista, incluso `flows []`;
`eval:prepare` copia esos requisitos a los nuevos ensayos.
Las cifras archivadas conservan su calificador congelado y no se recalculan
al corregir el script actual; no prueban la completitud de las rutas por vista.

### Resultado de esta implementacion

Se conservan los briefs, modelos/preguntas, transcripciones, skills congelados y
calificaciones reales en [evals\results](evals/results). La primera iteracion
comprende 24 corridas: 10/12 casos con todas las comprobaciones mecanicas en el
brazo con skill y 12/12 sin skill. Una diferencia es de proyeccion: SRE explicita
`waf: true`, un hecho ya indicado en la responsabilidad del brief. La otra son
rutas nombradas no solicitadas en mainframe; la revision semantica independiente
las considero una salvedad de presentacion, mientras el criterio mecanico
conservador las penaliza. No se oculta ninguna de las dos lecturas.

La instruccion revisada evita elevar recorridos plausibles a flujos confirmados.
Una segunda iteracion real sobre mainframe y el caso inedito da 2/2 casos completos
con skill y 1/2 sin skill; el baseline introdujo un flujo adicional. No se mezclan
estos cuatro ensayos dirigidos con los 24 originales ni se afirma superioridad
general. La muestra semantica independiente cubre diez salidas de la primera
iteracion, no fue ciega y no reemplaza la revision humana.

La ejecucion del motor acepta 12 soluciones / 34 vistas. La navegacion offline
pasa las 102 combinaciones vista/resolucion a 1440x900, 1600x1000 y 1920x1080,
incluidas las descargas reales. Se comprobo movimiento, edicion y reapertura
en Excalidraw local de las tres vistas del piloto, ALZ Gateway y NetApp; los extremos
siguen fuera de los objetos y junto a sus bordes despues de moverlos.
Una prueba negativa reproduce el antiguo salto al centro con `gap: 0`.
La compilacion y las 18 pruebas focalizadas pasan. El entorno comprobado es
Windows con Node 27 alpha/npm 12; el minimo declarado Node 22.12 no se ejecuto
como una matriz adicional.

Las entregas y recibos completos de esta corrida estan en `output\matrix-reviewed-2`,
`output\browser-reviewed-2` y `output\native-final-*`. Los visores estaticos reales
de skill-creator son `output\skill-review-iteration-1.html` y
`output\skill-review-iteration-2.html`. `output` no se versiona ni se distribuye
como galeria; regenera una carpeta nueva para otra corrida.
El resumen de evidencia y limites esta en [docs\verification.json](docs/verification.json).

### Suplemento T9: segunda iteracion completa

La comparacion de la skill entregada ya cubre los doce pares: veinte corridas
nuevas mas las cuatro anteriores, conservadas sin reautoria. Con la misma
rubrica mecanica se obtienen **69/69 (12/12 casos)** con skill y
**67/69 (10/12)** sin ella; la revision semantica independiente, no ciega,
obtiene 69/69 en ambos brazos. La diferencia son anotaciones de flujos no
solicitadas, no topologia perdida ni un fallo del motor. El nuevo par SRE
pasa 6/6 en ambos brazos, sin cambiar criterios ni borrar el desacuerdo previo.

Los **22 JSON positivos realmente escritos por los autores** pasan generate y
check con 62 vistas; las dos salidas de aclaraciones no se renderizan.
El visor consolidado es `output\t9-supplement\review.html` y el suplemento,
`output\t9-iteration-2-supplement.zip`. Los datos se conservan en
`evals\results\iteration-2-complete`. No se republica otro paquete npm
identico ni se modifican funcionalidades. El [informe del suplemento T9](docs/t9-supplement.md)
detalla cifras, procedencia, desacuerdos y limites; la medicion inicial
y sus archivos permanecen intactos.

## Distribucion

```powershell
New-Item -ItemType Directory .\output\package-01
npm pack --pack-destination .\output\package-01
```

El paquete incluye la CLI compilada, schema, catalogo/huellas, fuente OFL, referencias,
ejemplos y los dos skills. Excluye ZIP/cache de iconos, galeria, resultados
locales, evaluaciones voluminosas y dependencias de desarrollo. Una instalacion
limpia del `.tgz` necesita las dependencias npm o su cache. La instalacion local
expone `.\node_modules\.bin\cloud-diagram.cmd` en PowerShell; una instalacion
global autorizada expone `cloud-diagram`. El `--icons` puede apuntar a una cache
preparada por separado.

En un proyecto consumidor nuevo, el flujo de dos pasos tambien evita que npm
clasifique como descargas remotas las URLs reescritas por un proxy corporativo:

```powershell
npm install C:\paquetes\valegrajales-cloud-diagram-0.1.0.tgz --package-lock-only --omit-lockfile-registry-resolved --before=2026-11-30 --ignore-scripts --no-audit --no-fund
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
.\node_modules\.bin\cloud-diagram.cmd --help
```

Ambos pasos respetan el registro autorizado y no modifican `allow-remote`.
`npm ci --offline` solo sirve si npm puede recuperar todos los paquetes de su
cache. En la comprobacion con npm 12 y el proxy corporativo, una reinstalacion
offline siguio devolviendo `ENOTCACHED` para `unicode-trie@2.0.0` despues de una
instalacion conectada correcta; no se presenta esa reinstalacion como aprobada.
Esto no impide comprobar la ejecucion del producto instalado sin red.

El verificador de distribucion usa una carpeta nueva, inspecciona el `.tgz`,
instala sin scripts y ejecuta importacion de iconos, validacion, generacion y
comprobacion bajo un bloqueo de TCP/HTTP/DNS/fetch de Node:

```powershell
npm run test:package -- .\output\package-check-01 --registry-install
```

Sin `--registry-install`, tambien exige que la instalacion npm sea offline.
El bloqueo es un control de prueba, no un firewall del sistema operativo.

## Limitaciones conocidas

El layout es determinista y medido, pero deliberadamente acotado: hasta doce
nodos principales por vista y un eje de contencion visual por vista. Si no
encuentra corredores/etiquetas seguros, bloquea y pide dividir la vista; no
elimina relaciones ni coloca texto sobre componentes. Las vistas de red densas
pueden necesitar zoom o foco, especialmente a 1440x900.

SVG/PNG miden e incrustan Noto Sans; Excalidraw usa su fuente nativa Helvetica.
Se conserva topologia, geometria e iconos, pero no se promete igualdad
tipografica pixel a pixel con el editor. La prueba nativa usa Excalidraw
opensource servido temporalmente en loopback, sin el sitio alojado ni acceso
a servicios externos. La apertura del HTML normal no necesita servidor.

El JSON canonico y los recibos pueden contener requisitos, evidencia y nombres
internos: revisalos antes de compartirlos. El HTML omite los registros de
evidencia, pero no debe tratarse como una herramienta de anonimizado.
Los terminos del arte de Microsoft no se convierten en MIT por estar
incrustado en un diagrama. El codigo original es MIT.
