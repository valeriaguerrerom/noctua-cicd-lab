const request = require("supertest");
const app = require("../src/app");

describe("API", () => {
  test("GET /health responde ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe("ok");
  });

  test("GET /api/temas lista los temas", async () => {
    const res = await request(app).get("/api/temas");
    expect(res.status).toBe(200);
    expect(res.body.temas).toContain("matematicas");
  });

  test("GET /api/preguntas filtra por tema", async () => {
    const res = await request(app).get("/api/preguntas?tema=ciencias");
    expect(res.status).toBe(200);
    expect(res.body.preguntas.every((p) => p.tema === "ciencias")).toBe(true);
  });

  test("POST /api/simulacros crea un simulacro", async () => {
    const res = await request(app).post("/api/simulacros").send({ tema: "matematicas", cantidad: 2 });
    expect(res.status).toBe(201);
    expect(res.body.preguntas).toHaveLength(2);
  });

  test("POST /api/simulacros con datos inválidos devuelve 400", async () => {
    const res = await request(app).post("/api/simulacros").send({ tema: "nada", cantidad: 2 });
    expect(res.status).toBe(400);
  });

  test("POST /api/calificar devuelve el puntaje", async () => {
    const res = await request(app).post("/api/calificar").send({ respuestas: [{ id: 7, opcion: "Newton" }] });
    expect(res.status).toBe(200);
    expect(res.body.puntaje).toBe(100);
  });

  test("POST /api/calificar sin lista devuelve 400", async () => {
    const res = await request(app).post("/api/calificar").send({});
    expect(res.status).toBe(400);
  });

  test("sirve la página principal", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("Noctua");
  });
});
