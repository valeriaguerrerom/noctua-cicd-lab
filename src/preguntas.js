// Banco de preguntas de ejemplo. En la aplicación real vendrían de la base de datos.
const PREGUNTAS = [
  { id: 1, tema: "matematicas", enunciado: "¿Cuánto es 15 % de 200?", opciones: ["20", "30", "15", "35"], respuesta: "30" },
  { id: 2, tema: "matematicas", enunciado: "Si un triángulo tiene ángulos de 50° y 60°, ¿cuánto mide el tercero?", opciones: ["70°", "80°", "60°", "90°"], respuesta: "70°" },
  { id: 3, tema: "matematicas", enunciado: "¿Cuál es la pendiente de la recta y = 3x + 2?", opciones: ["2", "3", "5", "1/3"], respuesta: "3" },
  { id: 4, tema: "lectura", enunciado: "¿Qué tipo de texto busca convencer al lector?", opciones: ["Narrativo", "Argumentativo", "Descriptivo", "Instructivo"], respuesta: "Argumentativo" },
  { id: 5, tema: "lectura", enunciado: "¿Qué es una idea principal?", opciones: ["Un detalle", "Un ejemplo", "Lo esencial del texto", "El título"], respuesta: "Lo esencial del texto" },
  { id: 6, tema: "ciencias", enunciado: "¿Qué gas usan las plantas en la fotosíntesis?", opciones: ["Oxígeno", "Nitrógeno", "CO2", "Hidrógeno"], respuesta: "CO2" },
  { id: 7, tema: "ciencias", enunciado: "¿Cuál es la unidad de fuerza en el SI?", opciones: ["Joule", "Newton", "Pascal", "Watt"], respuesta: "Newton" },
  { id: 8, tema: "sociales", enunciado: "¿En qué año se proclamó la Constitución Política de Colombia vigente?", opciones: ["1886", "1991", "1810", "2000"], respuesta: "1991" },
];

const TEMAS = [...new Set(PREGUNTAS.map((p) => p.tema))];

function listarPreguntas(tema) {
  const lista = tema ? PREGUNTAS.filter((p) => p.tema === tema) : PREGUNTAS;
  // No se envía la respuesta correcta al cliente.
  return lista.map(({ respuesta, ...resto }) => resto);
}

function armarSimulacro(tema, cantidad) {
  if (!TEMAS.includes(tema)) {
    throw new RangeError(`Tema no válido. Temas disponibles: ${TEMAS.join(", ")}`);
  }
  const n = Number(cantidad);
  if (!Number.isInteger(n) || n < 1 || n > 20) {
    throw new RangeError("La cantidad debe ser un entero entre 1 y 20");
  }
  return listarPreguntas(tema).slice(0, n);
}

function calificar(respuestas) {
  if (!Array.isArray(respuestas)) {
    throw new TypeError("Se espera una lista de respuestas");
  }
  let correctas = 0;
  for (const { id, opcion } of respuestas) {
    const pregunta = PREGUNTAS.find((p) => p.id === id);
    if (pregunta && pregunta.respuesta === opcion) correctas += 1;
  }
  const total = respuestas.length;
  return { correctas, total, puntaje: total ? Math.round((correctas / total) * 100) : 0 };
}

module.exports = { TEMAS, listarPreguntas, armarSimulacro, calificar };
