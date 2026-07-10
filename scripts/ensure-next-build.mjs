import { existsSync, rmSync } from "node:fs"
import { execFileSync } from "node:child_process"

const requiredBuildFiles = [".next/BUILD_ID", ".next/prerender-manifest.json", ".next/routes-manifest.json"]
const hasCompleteBuild = requiredBuildFiles.every((filePath) => existsSync(filePath))

if (hasCompleteBuild) {
  console.log("Build Next.js encontrado.")
} else {
  console.log("Build Next.js ausente ou incompleto. Rodando npm run build...")
  rmSync(".next", { recursive: true, force: true })
  execFileSync("npm", ["run", "build"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  })
}
