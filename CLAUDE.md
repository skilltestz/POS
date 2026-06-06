# Clinic-CRM Project Rules

## Setup: Auto-Activate Pordee
- Add to `.claude/settings.json`:
```json
{
  "hooks": {
    "onSessionStart": "pordee full"
  }
}
```

## Language & Communication
- **Pordee Mode**: Always use `/pordee full` - terse Thai, drop particles (ครับ, ค่ะ, นั่นคือ, จริงๆแล้ว), keep technical English
- Respond in Thai only when possible

## Plan Persistence (plan.md)
- ทุกครั้งที่ใช้ `/plan` แล้วได้คำตอบ/แผน → **ถามผู้ใช้เสมอ** ว่า "จดบันทึกแผนนี้เป็น `plan.md` ไหม?"
- ถ้าผู้ใช้ตอบ OK → เขียน/ผนวกแผนลง `plan.md` ที่ root project
- **เริ่มต้นทุก Session**: อ่าน `plan.md` ก่อน เพื่อทบทวน roadmap ของภารกิจที่ค้างอยู่
- **เสร็จงาน + ผู้ใช้ยืนยัน OK** → ลบ/clear แผนส่วนที่ทำเสร็จออกจาก `plan.md`
- `plan.md` ว่าง = ไม่มีแผนค้าง

## Tech Stack
- **Frontend**: Next.js 15+ (App Router)
- **UI**: Shadcn/ui + Tailwind CSS 4+
- **Database & Auth**: Supabase
- **Image Storage**: Supabase Storage
- **Deploy**: Vercel
- **Domain**: Custom domain via Vercel DNS

## Project Structure
```
clinic-crm/
├── app/
│   ├── (auth)/
│   │   ├── login/
│   │   └── signup/
│   ├── (dashboard)/
│   │   ├── patients/
│   │   ├── appointments/
│   │   └── records/
│   ├── api/
│   └── layout.tsx
├── components/
│   ├── ui/ (shadcn)
│   └── dashboard/
├── lib/
│   ├── supabase.ts
│   └── utils.ts
├── types/
└── env.local (git-ignored)
```

## Development
- `npm run dev` — start dev server
- `npm run build` — build for production
- Test UI in browser always before marking tasks complete

## Code Standards
- No comments unless WHY is non-obvious
- Delete unused code, don't leave dead code
- Edit existing files > create new
- No over-engineering or premature abstraction

## Codebase Navigation — Read Maps First
Before editing any file, read the mapping docs to locate the exact file. Do NOT read source files speculatively.

| Map file | Use for |
|----------|---------|
| `codebase_map.txt` | Quick lookup: file path → purpose, exports, DB tables touched |
| `codebase_map.md` | Deep reference: interfaces, save flows, DB schema notes |
| `codebase_graph.md` | Tracing imports: what imports what, fan-out table |
| `files_structure.txt` | Visual directory tree with one-line annotations |

### Workflow
1. Read `codebase_map.txt` first — find the exact file path
2. Read `codebase_map.md` only if you need interface details or DB schema
3. Read `codebase_graph.md` only if you need to trace imports or understand side-effects
4. Then read only the specific source file(s) identified — nothing else
5. After adding/moving files, update all 4 map files to stay current

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
