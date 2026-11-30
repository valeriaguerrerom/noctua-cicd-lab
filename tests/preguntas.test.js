const { TEMAS, listarPreguntas, armarSimulacro, calificar } = require("../src/preguntas");

describe("banco de preguntas", () => {
  test("hay al menos un tema y ninguna pregunta expone la respuesta", () => {
    expect(TEMAS.length).toBeGreaterThan(0);
    listarPreguntas().forEach((p) => expect(p).not.toHaveProperty("respuesta"));
  });

  test("filtra por tema", () => {
    const mates = listarPreguntas("matematicas");
    expect(mates.length).toBeGreaterThan(0);
    mates.forEach((p) => expect(p.tema).toBe("matematicas"));
  });

  test("arma un simulacro con la cantidad pedida o menos si no alcanzan", () => {
    expect(armarSimulacro("lectura", 1)).toHaveLength(1);
    expect(armarSimulacro("lectura", 20).length).toBeLessThanOrEqual(20);
  });

  test("rechaza temas y cantidades inválidas", () => {
    expect(() => armarSimulacro("astrologia", 3)).toThrow(RangeError);
    expect(() => armarSimulacro("lectura", 0)).toThrow(RangeError);
    expect(() => armarSimulacro("lectura", "muchas")).toThrow(RangeError);
  });

  test("califica respuestas correctas e incorrectas", () => {
    const r = calificar([{ id: 1, opcion: "30" }, { id: 2, opcion: "90°" }]);
    expect(r).toEqual({ correctas: 1, total: 2, puntaje: 50 });
    expect(calificar([])).toEqual({ correctas: 0, total: 0, puntaje: 0 });
    expect(() => calificar("x")).toThrow(TypeError);
  });
});
