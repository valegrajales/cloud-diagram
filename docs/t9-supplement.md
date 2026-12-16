# Suplemento T9: segunda iteracion completa

Fecha: 2026-12-16. Motor entregado: `8fb5ebfe364a46e3b2c4cee21d8a76c3681077e4`.
Este suplemento completa la comparacion de la skill revisada; no cambia el
producto, sus instrucciones ni la rubrica.

## Resultados

Se ejecutaron los diez pares faltantes: **20 corridas nuevas**, con agentes
independientes y las mismas condiciones con/sin skill. Se reutilizaron, sin
reautoria, las cuatro corridas reales de mainframe y event-driven-research.
La segunda iteracion consolidada contiene **12 pares / 24 corridas**, una por
caso y brazo. Sumada a la primera, hay 48 corridas de autoria distintas,
no 52: los cuatro ensayos dirigidos no se cuentan dos veces.

| Medicion | Con skill | Sin skill |
|---|---:|---:|
| Casos completos, rubrica mecanica original | 12/12 | 10/12 |
| Comprobaciones mecanicas originales | 69/69 | 67/69 |
| Revision semantica independiente, no ciega | 69/69 | 69/69 |
| JSON positivos aceptados por generate y check | 11/11 | 11/11 |
| Vistas generadas desde esos JSON | 31 | 31 |
| Salidas de aclaraciones, deliberadamente sin diagrama | 1 | 1 |

| Caso | Mecanico con skill | Mecanico sin skill | Vistas por modelo |
|---|---:|---:|---:|
| Polyglot persistence | 6/6 | 5/6 | 4 |
| Scalable cloud applications and SRE | 6/6 | 6/6 | 3 |
| Protect APIs | 6/6 | 6/6 | 2 |
| Modernize mainframe and midrange data | 6/6 | 5/6 | 2 |
| Azure NetApp Files Object REST API | 6/6 | 6/6 | 2 |
| Enterprise BI with Microsoft Fabric | 6/6 | 6/6 | 3 |
| Baseline Microsoft Foundry chat | 6/6 | 6/6 | 3 |
| AI Landing Zone Standalone | 6/6 | 6/6 | 3 |
| AI Landing Zone Platform Hub | 6/6 | 6/6 | 3 |
| AI Gateway + Platform Hub | 6/6 | 6/6 | 4 |
| Caso inedito event-driven-research | 6/6 | 6/6 | 2 |
| Ambiguous private API | 3/3 | 3/3 | No se renderiza |

Benchmark promedia la tasa de cada caso: 100% frente a 97.22%, con dispersion
entre casos, no entre repeticiones. No es otro denominador para el conteo
67/69 ni una medida de variabilidad estocastica de los agentes.

Las dos diferencias mecanicas del baseline son flujos nombrados no solicitados:
19 recorridos de una sola operacion en polyglot y cuatro recorridos conectados
en mainframe. El proyector original rechaza esas anotaciones adicionales.
La revision semantica las distingue de conexiones inventadas: no encontro
perdida de requisitos ni topologia adicional, pero esos recorridos no prueban
un flujo de trabajo confirmado por un interesado. Se conservan ambas lecturas;
no se sustituyen las cifras mecanicas por las semanticas.

En **SRE**, ambos modelos nuevos conservan la responsabilidad explicita
`Terminate public HTTPS and apply WAF.` y no agregan `config.waf`.
Ambos obtienen 6/6 sin cambiar el proyector. El desacuerdo de la primera
iteracion sobre un `waf: true` compatible con aquella responsabilidad sigue
archivado con su calificacion original; no era evidencia de un defecto del
validador. Este nuevo par no demuestra que la revision de la skill causara
el cambio de representacion.

## Control del experimento

- Skill entregada/revisada: SHA256
  `a17e695cd767ac7e70160470987df6b68b1ca67385bb7deab65475351bbb7d50`.
- Contrato de modelo: SHA256
  `9980e0f158dae2eb514caafc67613e428a251a60fc3e0aa1fbc2a5be23f3d434`.
- Calificador mecanico, sin cambios: SHA256
  `ac42da61be8749a4a30ea315d5ecb514f61539eae4b9af9cff01a8b267f5be5b`.
- Mismos briefs, metadatos, afirmaciones, catalogo y CLI de validacion congelado
  que la segunda iteracion original. Solo el brazo con skill lee la skill y su
  contrato. No se establecieron overrides de modelo, razonamiento o limites,
  ni se instalaron dependencias; el modelo ejecutor exacto no fue expuesto.
- Se verificaron **513 archivos originales** sin cambios y **20 archivos**
  reutilizados identicos, incluidos JSON, transcripciones, imagenes y notas
  de calificacion. Tambien se comprobaron las copias del runtime congelado.
- Los resultados de la primera iteracion y la segunda iteracion parcial
  permanecen intactos. Sus visores y el ZIP/paquete originales no se reemplazan.

Nota de mantenimiento posterior a esta medicion: el calificador actual incluye
las selecciones `views[].flows` en la comparacion factual. El proyector congelado
las omitia aunque comprobara los flujos globales. Se corrige esa omision para
futuras calificaciones; los puntajes, SHA256 y archivos de esta medicion historica
permanecen intactos y no representan una recalificacion con el script corregido.
Esas calificaciones historicas no prueban la completitud de las rutas por vista.
Los briefs actuales de `examples` ahora explicitan tambien la seleccion de
flujos por vista, incluidas las listas vacias. No se agregan esos requisitos
retroactivamente a los insumos congelados de este suplemento.

La revision independiente inspecciono los 24 registros, los doce briefs y
los resultados reales, sin consultar skills, oraculos ni notas mecanicas.
Valido los 22 modelos con el runtime permitido y califico sustantivamente
las dos salidas de preguntas. Las etiquetas de los brazos eran visibles:
**independiente no significa ciega**.

## Generacion real, separada de la autoria

Se ejecutaron **22 generate + 22 check**, con los 22 JSON realmente producidos
en esta comparacion, no con los modelos fijos de regresion. Se aceptaron
**62 vistas**, con SVG, PNG, Excalidraw y HTML. Cada entrega conserva exactamente
los bytes del JSON de su autor y su SHA256. Las 44 llamadas corrieron bajo el
guard TCP/HTTP/DNS/fetch de Node y registraron cero intentos de red.

Las dos salidas ambiguas solo contienen preguntas y no se pasaron a generate.
No se observaron fallos de generacion o comprobacion del producto en esta
muestra. Una diferencia de autoria/calificacion no se presenta como fallo
del motor. Estos resultados tampoco renombran como propias las 102 pruebas
de navegador de los modelos fijos ni la matriz nativa anterior.

## Archivos revisables

Todas estas rutas son relativas al **workspace**:

| Archivo/directorio | Contenido |
|---|---|
| `output\t9-iteration-2-supplement.zip` | Suplemento portable, sin otro paquete npm |
| `output\t9-supplement\review.html` | Visor estatico original de skill-creator: 24 salidas, Benchmark y contexto de la primera iteracion |
| `output\t9-supplement\report.json` | Cifras, calificaciones originales y resultados de las entregas |
| `output\t9-supplement\independent-semantic-review.json` | Revision independiente completa y salvedades |
| `output\t9-supplement\authored-deliveries` | Las 22 entregas generadas desde JSON de autores |
| `output\t9-supplement\render-receipts` | Comandos, stdout/stderr, SHA256 y registros de red |
| `output\t9-supplement\viewer-evidence-offline` | Navegacion de las 24 salidas y Benchmark offline, capturas y cero peticiones externas |
| `evals\results\iteration-2-complete` | Briefs, JSON/preguntas, transcripciones, ambas calificaciones, snapshots y procedencia versionables |

Dentro del ZIP, abrir `review.html`; consultar `evaluation` para los requisitos
completos y registros brutos, `authored-deliveries` para las arquitecturas y
`render-receipts` para los comandos. `rubric-and-harness` permite inspeccionar
el proyector original y el verificador usado; se ejecutan desde el repositorio,
no son otra distribucion del producto. Se incluyen las licencias originales.

Para comprobar de nuevo un JSON conservado, usar una instalacion preparada
segun el README y una carpeta de salida **nueva**:

```powershell
node .\dist\cli.js generate .\evals\results\iteration-2-complete\eval-2-sre\with_skill\outputs\architecture.json --icons .\.cache\icons --out .\output\sre-recheck-nuevo --json
node .\dist\cli.js check .\output\sre-recheck-nuevo --json
```

El visor se genero con el `eval-viewer\generate_review.py` real de skill-creator,
`--static`, el benchmark consolidado y `--previous-workspace` de la primera
iteracion. La prueba offline detecto que su plantilla upstream intentaba cargar
Google Fonts y SheetJS desde CDN. No es un fallo del generador de arquitecturas.
Se conserva ese intento fallido y el HTML original como `review-upstream.html`.
La copia entregada elimina exclusivamente esos cuatro imports/preconnects,
usa las fuentes locales de respaldo y conserva estilos, controles, salidas,
datos y calificaciones. SheetJS no se necesita para estos resultados JSON/PNG.
`offline-adaptation.json` registra la transformacion y sus huellas; no se
modifica la instalacion de skill-creator ni los visores historicos.
La copia final paso la navegacion de ida y vuelta por las 24 salidas y
los doce desgloses de Benchmark, sin errores JavaScript ni peticiones HTTP,
en un contexto offline de 1600x1000. No se escribieron ni enviaron evaluaciones
humanas. El ZIP conserva el HTML upstream como texto diagnostico, no como
otra pagina de entrada.

## Limites de interpretacion

Una corrida por caso/brazo no mide variabilidad ni superioridad general.
Hay cuatro ejecuciones retenidas de una fase anterior, no un muestreo
simultaneo repetido. Los briefs detallados y el validador comun hacen poco
discriminantes muchas afirmaciones. No se demuestra una ventaja semantica
de un brazo: la diferencia numerica proviene de la politica conservadora
sobre anotaciones de flujos.

El aislamiento se impone por instrucciones, no por un sandbox de archivos.
No se recibieron duraciones reales de autoria, tokens, conteos de herramientas
ni el identificador exacto del modelo ejecutor. Los `elapsed` de read_agent
se conservan como observaciones, no se usan como duraciones de ejecucion.
No hay aprobacion humana, revision perceptual de las 62 vistas ni una nueva
matriz completa de navegador/editor para ellas. La instalacion npm offline,
la version minima de Node y los demas limites anteriores no se vuelven a
medir ni se declaran resueltos mediante este suplemento.
