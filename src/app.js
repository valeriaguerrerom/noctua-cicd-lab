const path = require("node:path");
const express = require("express");
const { TEMAS, listarPreguntas, armarSimulacro, calificar } = require("./preguntas");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

// Endpoint de salud: lo usan Kubernetes (probes) y el monitoreo.
app.get("/health", (_req, res) => {
  res.json({ estado: "ok", version: process.env.APP_VERSION || "dev" });
});

app.get("/api/temas", (_req, res) => {
  res.json({ temas: TEMAS });
});

app.get("/api/preguntas", (req, res) => {
  res.json({ preguntas: listarPreguntas(req.query.tema) });
});

app.post("/api/simulacros", (req, res) => {
  try {
    const { tema, cantidad } = req.body || {};
    res.status(201).json({ tema, preguntas: armarSimulacro(tema, cantidad) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/calificar", (req, res) => {
  try {
    res.json(calificar(req.body && req.body.respuestas));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = app;
