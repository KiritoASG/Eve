# Eve: identidad visual

La lámina `../../../referencias/eve-concepto-base-v1.png` conserva el primer concepto. La referencia vigente para la cara y las expresiones es `../../../referencias/eve-expresiones-v2.png`.

## Forma base

- Pequeño espíritu flotante con cuerpo ancho, tipo trapezoide redondeado, base suavemente asimétrica y proporción compacta.
- Cuerpo mate blanco verdoso frío con sombreado gris sutil; sin contorno luminoso ni neón.
- Dos ojos cuadrados redondeados color carbón, integrados en el cuerpo. Las expresiones cambian sobre todo con su forma, altura e inclinación.
- Sin nariz, orejas, pelo, aletas ni mandíbula marcada. La boca es opcional y muy pequeña, solo en la expresión de habla.
- Ilustración propia de Eve; no reutilizar la mascota, silueta exacta, ilustraciones ni marca de Troko.

## Reposo en el notch

Eve se comprime suavemente como plastilina, sin perder su forma vertical redondeada; los ojos quedan dentro del cuerpo, visibles y atentos. Al pasar el cursor se estira un poco; al abrir el panel vuelve a su pose más alta. El cuerpo vive en `eve-body.svg`; los ojos y cambios de pose se dibujan con HTML/CSS para que sigan nítidos a cualquier tamaño.

## Banco inicial de diez expresiones

1. Reposo atento
2. Escucha
3. Alegría
4. Festejo
5. Curiosidad/sorpresa
6. Pensamiento
7. Habla
8. Afecto
9. Sueño
10. Alerta

La hoja v2 presenta diez variantes sin rótulos, ordenadas de izquierda a derecha y de arriba abajo: reposo atento, escucha, alegría, festejo, curiosidad, pensamiento, habla, afecto, sueño y sorpresa/alerta. Las expresiones deben seguir funcionando en el notch, donde Eve se ve muy pequeña.

La hoja es una referencia de diseño, no un sprite integrado. El cuerpo actual vive en `eve-body.svg`; ojos y estados se dibujan con HTML/CSS para mantenerlos nítidos a cualquier tamaño. El runtime conecta atención, escucha, alegría, festejo al completar una tarea, curiosidad al acercarse/abrir el panel, pensamiento, habla, afecto tras mensajes cariñosos, sueño por inactividad y alerta por recordatorios.
