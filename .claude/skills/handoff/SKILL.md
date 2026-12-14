---
name: handoff
description: Compact the current conversation into a handoff document for another agent to pick up.
argument-hint: "What will the next session be used for?"
disable-model-invocation: true
---

Write a handoff document summarising the current conversation so a fresh agent can continue the work. Save to the temporary directory of the user's OS (`$TMPDIR`, else `/tmp`; `%TEMP%` on Windows) - not the current workspace.

Start the document with the date and time you wrote it, and tell the next agent that every claim was true then but may have moved on: check any state (branches, PRs, issues) before acting on it.

Include a "suggested skills" section in the document, naming which skills the next agent should call the Skill tool for.

Do not duplicate content already captured in other artifacts (specs, plans, ADRs, issues, commits, diffs). Reference them by path or URL instead.

Redact any sensitive information, such as API keys, passwords, or personally identifiable information.

If the user passed arguments, treat them as a description of what the next session will focus on and tailor the doc accordingly.

## xlndr adaptation (overrides the save location above)

Inside the xlndr team, the handoff document is a traced deliverable, not a temp file:

- Write it in French, in plain words, inclusive writing with the middle dot (·).
- Save it to the Drive folder `xlndr_equipe/05_Agents/<rôle>/`, named `AAAA-MM-JJ_reprise-<sujet>.md`. If the Drive is unreachable, save it to `/mnt/project-files/equipe-xlndr/<sujet>/` and say that it still has to be copied to the Drive.
- Add a dated line to the "Journal de bord xlndr" with the link to the document.
- Never write a secret, password, token or personal data in it: point to the Vaultwarden vault or the `xlndr-secrets` repo instead.
- End with the "Point d'étape" block of the team's common rules (Fait, En cours, À toi de jouer, Temps, Autorisations, Coût).
