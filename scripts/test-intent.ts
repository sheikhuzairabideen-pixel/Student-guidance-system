import { getSeedOffices } from "@/lib/campus/data";
import { detectIntent } from "@/lib/ai/intent";
import { chunkHandbook } from "@/lib/rag/chunk";
import { retrieveHandbookLocal } from "@/lib/rag/local-retrieve";
import { readFileSync } from "node:fs";
import path from "node:path";

const CASES: Array<{ message: string; expect: string }> = [
  { message: "I lost my student ID card, what should I do?", expect: "navigate:students-advisor" },
  { message: "How do I apply for a vehicle pass?", expect: "navigate:campus-security" },
  { message: "I want to get a library card", expect: "navigate:library" },
  { message: "I need to drop this semester and rejoin later", expect: "navigate:semester-examination-cell" },
  { message: "I want to change my major from chemistry to botany", expect: "clarify:deans" },
  { message: "How can I verify my degree?", expect: "online:verification-attestation" },
  { message: "When are my exam results announced?", expect: "online:controller-examinations" },
  { message: "How do I report a harassment complaint?", expect: "online:students-advisor" },
  { message: "What is the attendance policy?", expect: "informational:none" },
  { message: "Where is the library?", expect: "navigate:library" },
  { message: "What are the library timings?", expect: "informational:library" },
  { message: "I can't pay my fees, can I get financial aid?", expect: "navigate:sfao" },
  { message: "Where is the computer science department?", expect: "navigate:cs-department" },
  { message: "I lost my wallet on campus", expect: "navigate:campus-security" },
  { message: "How much are the fees?", expect: "online:none" },
  { message: "I need a recommendation letter from my department", expect: "clarify:department" },
];

function main(): void {
  const offices = getSeedOffices();
  let failures = 0;

  for (const testCase of CASES) {
    const intent = detectIntent(testCase.message, offices);
    const actual =
      intent.kind === "clarify"
        ? `clarify:${intent.clarification?.includes("department are you in") ? "department" : "deans"}`
        : `${intent.kind}:${intent.officeSlug ?? "none"}`;
    const pass = actual === testCase.expect;
    if (!pass) failures++;
    console.log(
      `${pass ? "PASS" : "FAIL"}  ${testCase.message}\n` +
        `      expected ${testCase.expect} | got ${actual} (conf ${intent.confidence})` +
        (intent.clarification ? `\n      ask: ${intent.clarification}` : ""),
    );
  }

  const raw = readFileSync(path.join(process.cwd(), "data", "handbook.txt"), "utf8");
  const chunks = chunkHandbook(raw);
  console.log(`\nHandbook chunks: ${chunks.length} across pages ${chunks[0]?.pageStart}–${chunks[chunks.length - 1]?.pageEnd}`);

  const queries = ["lost id card", "vehicle pass", "library membership", "semester drop", "degree verification"];
  for (const query of queries) {
    const [top] = retrieveHandbookLocal(query, 1);
    console.log(`  "${query}" → page ${top?.pageStart ?? "?"} (${top?.section ?? "no section"}) score ${top?.score.toFixed(3)}`);
  }

  if (failures > 0) {
    console.error(`\n${failures} intent case(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll intent cases passed.");
}

main();
