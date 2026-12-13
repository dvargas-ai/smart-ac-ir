# Diseño de la app

> Estado: **explorando variantes con Figma AI** ([prompt](prompt-figma-ai.md)). La propuesta 1 se descartó por ser demasiado genérica y se queda solo como referencia. Las funciones de la app están en [`docs/producto/requisitos-app.md`](../../docs/producto/requisitos-app.md).

## Propuesta 1 (descartada): "Vidrio de noche" (Liquid Glass / glassmorphism)

- **Idea:** fondo oscuro con luces frías difuminadas y tarjetas de vidrio esmerilado encima. Un solo color de acento, que representa el frío, marca lo que está activo.
- **Colores:** fondo `#070B16`, acento frío `#7DD3FC` (alternativas: `#5EEAD4` menta, `#C4B5FD` lavanda, `#93C5FD` azul), luz de fondo `#3B5BDB`, conectado `#4ADE80`, aviso `#FDBA74`.
- **Tipografía:** Space Grotesk para números y títulos; Inter para el texto.
- **Vidrio:** fondo blanco al 8 %, borde blanco al 20 % de 1 px, brillo superior blanco al 25 %, `backdrop-filter: blur(24px) saturate(160%)`, esquinas de 22 a 32 px.
- **Pantallas:** Control (dial de temperatura, encendido, modo, ventilador, sensores), Historial (temperatura con franjas del compresor, energía estimada con rango, avisos) y Horarios (reglas con interruptor y límites de seguridad).

## Reglas de diseño

1. La temperatura se lee en menos de 1 segundo.
2. Botones de 44 px o más, para usar con una mano.
3. Todo lo estimado dice «estimado» y lleva su rango (coherente con la parte de ciencia de datos).
4. El acento solo marca lo activo.
5. El texto mantiene un contraste accesible aunque esté sobre vidrio.

Los archivos `propuesta-1/*.dc.html` son los prototipos (formato de canvas de diseño). La PWA final se implementará en React + TypeScript a partir de la propuesta elegida.
