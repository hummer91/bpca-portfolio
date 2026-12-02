#!/usr/bin/env bash
# 가상 브랜드의 "사람으로 치면" 포트레이트를 Codex CLI 의 이미지 생성 도구로 만든다.
# 데모 실행에는 필요 없다. 이미지를 다시 만들 때만 쓴다(결과는 public/images/portraits/<id>.webp).
#
#   scripts/generate-portraits.sh [브랜드 id ...]     (id 를 빼면 전부)
#
# 프롬프트는 data/ai-responses/<id>.json 의 visual.image_prompt. 운영 서비스는 같은 프롬프트 구조를
# gemini-2.5-flash-image 로 보낸다. sharp 를 찾을 수 있으면(NODE_PATH 등) 가로 800px WebP 로 줄인다.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/public/images/portraits"
mkdir -p "$OUT"
ids=("$@")
[[ ${#ids[@]} -gt 0 ]] || mapfile -t ids < <(ls "$ROOT/data/brands" | sed 's/\.json$//')

for id in "${ids[@]}"; do
  prompt=$(node -e 'const r=require(process.argv[1]); process.stdout.write(r.visual?.image_prompt ?? "")' "$ROOT/data/ai-responses/$id.json")
  [[ -n "$prompt" ]] || { echo "✗ $id: visual.image_prompt 없음"; continue; }
  work=$(mktemp -d)
  timeout 600 codex exec --skip-git-repo-check -C "$work" -s workspace-write \
    "Use your image generation tool to create exactly one image from the prompt below, in a vertical 4:5 aspect ratio.
Save the generator's output unchanged as $id.png in the current working directory.
Do not post-process it: no recoloring, palette quantization, cropping or resizing. Do not create any other files.

PROMPT: $prompt" > "$work/codex.log" 2>&1 || true
  if ! file "$work/$id.png" 2>/dev/null | grep -q 'PNG image'; then
    echo "✗ $id: 이미지가 만들어지지 않음 (로그: $work/codex.log)"; continue
  fi
  if node -e 'require("sharp")' 2>/dev/null; then
    node -e 'require("sharp")(process.argv[1]).resize({ width: 800, withoutEnlargement: true }).webp({ quality: 82 }).toFile(process.argv[2])' \
      "$work/$id.png" "$OUT/$id.webp"
    rm -f "$OUT/$id.png"
    echo "✓ $id: public/images/portraits/$id.webp ($(stat -c %s "$OUT/$id.webp") bytes)"
  else
    cp "$work/$id.png" "$OUT/$id.png"
    echo "✓ $id: public/images/portraits/$id.png (sharp 없음, PNG 그대로)"
  fi
  rm -rf "$work"
done
