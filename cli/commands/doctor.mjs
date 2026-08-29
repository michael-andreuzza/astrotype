import path from "node:path";
import { runDoctorChecks, toJsonPayload } from "../lib/doctor-checks.mjs";
import { printDoctorReport } from "../lib/doctor-reporter.mjs";

export async function doctorCommand(options = {}) {
  const targetDir = path.resolve(options.cwd || process.cwd());
  const fix = options.fix === true;
  const json = options.json === true;

  const { results, fixesApplied } = runDoctorChecks({
    targetDir,
    fix,
  });

  if (json) {
    console.log(
      JSON.stringify(
        toJsonPayload({
          targetDir,
          fix,
          results,
          fixesApplied,
        }),
        null,
        2
      )
    );
  } else {
    console.log(`astrotypes doctor (${targetDir})\n`);
    printDoctorReport({ results, fixesApplied });
  }

  const hasFailures = results.some((result) => result.status === "fail");
  if (hasFailures) process.exit(1);
}

