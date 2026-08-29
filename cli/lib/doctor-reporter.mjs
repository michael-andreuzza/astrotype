import { summarizeResults } from "./doctor-checks.mjs";

const ORDER = { fail: 0, warn: 1, pass: 2 };

function statusLabel(status) {
  if (status === "fail") return "FAIL";
  if (status === "warn") return "WARN";
  return "PASS";
}

export function printDoctorReport({ results, fixesApplied }) {
  const sorted = [...results].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  for (const result of sorted) {
    console.log(`${statusLabel(result.status)} ${result.title} - ${result.message}`);
    for (const detail of result.details || []) {
      console.log(`  - ${detail}`);
    }
  }

  if (fixesApplied.length > 0) {
    console.log("\nApplied fixes:");
    for (const fix of fixesApplied) {
      console.log(`  - ${fix}`);
    }
  }

  const summary = summarizeResults(results);
  console.log(`\n${summary.line}`);
  console.log(summary.recommendation);
  return summary;
}

