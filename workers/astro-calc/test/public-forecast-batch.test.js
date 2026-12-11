import test from "node:test";
import assert from "node:assert/strict";
import { generatePublicForecastCandidate, PUBLIC_FORECAST_AI_MODEL } from "../src/public-forecast-batch.js";

const signs=["aries","taurus","gemini","cancer","leo","virgo","libra","scorpio","sagittarius","capricorn","aquarius","pisces"];
const snapshot={schemaVersion:1,status:"ready_for_generation",period:"today",cadence:"daily",periodRange:"2026-12-11",source:{sha256:"fixture"},items:signs.map(sign=>({sign,facts:{date_ref:"2026-12-11",sky_snapshot:{sun:{planet:"Солнце",sign:"Стрелец",retrograde:false},moon:{planet:"Луна",sign:"Весы",retrograde:false},mercury:{planet:"Меркурий",sign:"Стрелец",retrograde:true},venus:{planet:"Венера",sign:"Скорпион",retrograde:false},mars:{planet:"Марс",sign:"Лев",retrograde:false}},key_aspects:[],key_event:null}}))};
const valid={focus:"Сегодня полезно спокойно распределить задачи, проверить договорённости и оставить время для вопросов, которые требуют внимания. Последовательные действия помогут увидеть практический результат и не распыляться на второстепенные дела сегодня.",do:"Составь короткий список приоритетов и начни с самого важного дела.",avoid:"Не соглашайся на новые обязательства, пока не оценишь свободное время."};

test("public batch requires explicit live confirmation and never calls AI otherwise",async()=>{
 let calls=0; const ai={async run(){calls++;return {response:valid};}};
 await assert.rejects(()=>generatePublicForecastCandidate(snapshot,ai),/confirmLiveAI/);
 assert.equal(calls,0);
});

test("public batch makes 12 sequential calls and returns review-only candidate",async()=>{
 const calls=[]; const ai={async run(model,payload){calls.push({model,payload});return {response:valid};}};
 const candidate=await generatePublicForecastCandidate(snapshot,ai,{confirmLiveAI:true});
 assert.equal(calls.length,12);
 assert.ok(calls.every(call=>call.model===PUBLIC_FORECAST_AI_MODEL));
 assert.equal(candidate.itemCount,12);
 assert.equal(candidate.status,"needs_editorial_review");
 assert.equal(candidate.publication.approved,false);
 assert.equal(candidate.publication.published,false);
 assert.equal(candidate.items[0].copy.focus,valid.focus);
 assert.ok(calls[0].payload.messages[1].content.includes("Компактные расчётные факты"));
});

test("public batch aborts on first provider error without retries",async()=>{
 let calls=0; const ai={async run(){calls++;throw new Error("quota exhausted");}};
 await assert.rejects(()=>generatePublicForecastCandidate(snapshot,ai,{confirmLiveAI:true}),/quota exhausted/);
 assert.equal(calls,1);
});

test("public batch rejects an empty snapshot before any model call",async()=>{
 let calls=0; const ai={async run(){calls++;return {response:valid};}};
 const broken={...snapshot,items:[]};
 await assert.rejects(()=>generatePublicForecastCandidate(broken,ai,{confirmLiveAI:true}),/Некорректный snapshot/);
 assert.equal(calls,0);
});

test("single-sign weekly preview makes exactly one Qwen call and remains review-only",async()=>{
 const calls=[]; const one={...snapshot,period:"this_week",cadence:"weekly",items:[snapshot.items[0]]};
 const ai={async run(model,payload){calls.push({model,payload});return {response:valid};}};
 const candidate=await generatePublicForecastCandidate(one,ai,{confirmLiveAI:true});
 assert.equal(calls.length,1);
 assert.equal(calls[0].model,"@cf/qwen/qwen3.8-27b");
 assert.equal(candidate.itemCount,1);
 assert.equal(candidate.items[0].sign,"aries");
 assert.equal(candidate.items[0].period,"this_week");
 assert.equal(candidate.status,"needs_editorial_review");
 assert.equal(candidate.publication.published,false);
});
