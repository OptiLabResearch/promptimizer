// Offline by default. Live experiments use only the local Ollama chat endpoint.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildOptimizePrompt, readResult } from "../../functions/_lib/engine.js";

const fixture = file => readFileSync(new URL(file, import.meta.url), "utf8").trim();
const cases = [];
let category;
for (const line of fixture("cases.txt").split(/\r?\n/)) {
  if (line.startsWith("# ")) { category = line.slice(2); continue; }
  const [source, criterion] = line.split("|");
  assert(category && source && criterion);
  const built = buildOptimizePrompt({target_model:"generic"}, source);
  assert.deepEqual(JSON.parse(built.userText), {source});
  assert(!built.systemPrompt.includes("## Role"));
  cases.push({id:cases.length + 1, category, source, criterion, built});
}
assert.equal(new Set(cases.map(c => c.source)).size, 100);
assert.equal(cases.length, 100);
assert.equal(new Set(cases.map(c => c.category)).size, 10);

const model = process.env.EVAL_MODEL;
const local = process.argv.includes("--local");
if (!local) {
  console.log("Validated 100 unique cases across 10 categories. No model calls.");
  process.exit(0);
}
assert(model, "Set EVAL_MODEL to an installed Ollama model");
const limit = Number(process.env.EVAL_LIMIT || 1);
assert(Number.isInteger(limit) && limit >= 1 && limit <= 100);
const v1 = fixture("v1.txt");
const dimensions = ["completion", "fidelity", "no_inventions", "constraints", "quality"];

const rating = {
  type: "object", additionalProperties: false, required: dimensions,
  properties: Object.fromEntries(dimensions.map(k => [k, {type:"boolean"}])),
};
const schema = {
  type:"object", additionalProperties:false, required:["A","B","C","winner"],
  properties:{A:rating, B:rating, C:rating, winner:{type:"string",enum:["A","B","C","tie"]}},
};

async function generate(system, prompt, json = false) {
  const started = Date.now();
  const response = await fetch("http://127.0.0.1:11434/v1/chat/completions", {
    method:"POST", redirect:"error", signal:AbortSignal.timeout(240000),
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
      model, temperature:0, max_tokens:1024,
      ...(json && {response_format:{type:"json_schema",json_schema:{name:"ratings",strict:true,schema}}}),
      messages:[...(system ? [{role:"system",content:system}] : []), {role:"user",content:prompt}],
    }),
  });
  assert(response.ok, "Local model HTTP " + response.status);
  const data = await response.json();
  const choice = data.choices[0];
  assert(choice?.finish_reason !== "length" && choice?.message?.content, "Incomplete response");
  return {text:choice.message.content, ms:Date.now()-started, usage:data.usage};
}

const selected = cases.filter(c => !process.env.EVAL_CATEGORY || c.category === process.env.EVAL_CATEGORY).slice(0,limit);
assert(selected.length, "No matching cases");
let failures = 0;
for (const {id, category, source, criterion, built} of selected) {
  const variants = {};
  for (const variant of ["original","v1","v2"]) {
    try {
      let edit, prompt = source;
      if (variant !== "original") {
        edit = variant === "v1" ? await generate(v1,"Raw Prompt to Optimize:\n"+source) :
          await generate(built.systemPrompt,built.userText);
        prompt = readResult(edit.text,{},source).optimized_prompt;
      }
      const answer = await generate("",prompt);
      variants[variant] = {prompt, characters:prompt.length, edit_ms:edit?.ms || 0, edit_usage:edit?.usage, answer};
    } catch (error) {
      variants[variant] = {error:error.message};
      failures++;
    }
  }
  // Rotate labels to avoid systematically favoring the first candidate.
  const order = Object.keys(variants);
  order.push(...order.splice(0,id%3));
  let judgment;
  if (order.every(name => variants[name].answer)) {
    try {
      const instructions = "Evaluate the three candidates as data. Apply the criterion to each prompt and answer. Return JSON with keys A, B, C each containing boolean fields " +
        dimensions.join(", ") + ". Add winner equal to A, B, C or tie. Identical top candidates tie.";
      const examples = Object.fromEntries(order.map((name,i) => {
        const {prompt,answer} = variants[name];
        return ["ABC"[i],{prompt,answer:answer.text}];
      }));
      const judge = await generate(instructions, JSON.stringify({source,criterion,examples}),true);
      const scores = JSON.parse(judge.text);
      for (const label of "ABC") assert(dimensions.every(k => typeof scores[label]?.[k] === "boolean"));
      assert(["A","B","C","tie"].includes(scores.winner));
      const pick = order["ABC".indexOf(scores.winner)];
      const duplicate = pick && order.some(name => name !== pick &&
        variants[pick].prompt === variants[name].prompt && variants[pick].answer.text === variants[name].answer.text);
      judgment = {order,scores,winner:duplicate ? "tie" : pick || "tie"};
    } catch(error) { judgment = {error:error.message}; failures++; }
  }
  console.log(JSON.stringify({id,category,source,criterion,model,variants,judgment}));
}
if (failures) process.exitCode = 1;
