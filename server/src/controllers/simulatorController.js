import { simulator } from '../services/simulator/index.js';

export const status = (_req, res) => res.json(simulator.status());

export async function start(_req, res) {
  res.json(await simulator.start());
}

export const stop = (_req, res) => res.json(simulator.stop());

export const config = (req, res) => res.json(simulator.setConfig(req.valid.body));

export async function inject(req, res) {
  const result = await simulator.inject(req.valid.body.scenario);
  res.status(202).json(result);
}
