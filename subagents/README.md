# subagents

A Claude Code mod that puts every subagent of the turn on one line above the
prompt. No pane, no cards: a row the width of the band, each agent in its own
color, with a cell of a colored strip per tool call so you can see who is
reading, who is editing and who is stuck.

![The subagents row on top of the limits and where-am-i bands](../assets/subagents.png)

| Part | What it shows |
| --- | --- |
| `agents n` | How many agents the row holds, yellow while any still runs, green once they are all done |
| `●` / `✓` | One agent: a filled dot in its own color while it runs, a green check when it finishes |
| Type | The agent type it was spawned as (`Explore`, `general-purpose`, a plugin's), shortened at a word boundary when the row is tight |
| Strip | One `━` cell per recent tool call, colored by what the tool does |
| Tool | The tool it is in now, and what that tool is on: the command, the file name, the pattern |

- **Layout:** always one line. As the terminal narrows the row sheds detail in
  seven steps before it sheds an agent — the target, then the tool name, then
  the strip shortens and the names shorten, down to a mark each and `+3` for
  the rest. A six-agent row fits in 80 columns.
- **Colors:** limits-meter's and where-am-i's inks, so the three rows read as
  one band. Agents cycle blue, mauve, sky, peach, green, yellow in spawn
  order; red is left to the alarms. Tools are colored by what they do: reads
  blue, searches mauve, writes peach, shells green, web sky.
- **Lifetime:** an agent joins the row when it is spawned and keeps its place,
  with a green `✓`, until you send the next prompt. One still running in the
  background outlives the turn that spawned it, so it stays on the row.
- **`/subagents`** prints what the row has no space for: each agent's task,
  call count and current tool. `/subagents hide` and `/subagents show` turn
  the row off and on everywhere.
- **Stacks** with the other mods' bands instead of replacing them.

## Install

```text
/plugin install subagents --marketplace luisgb14/benlabs-mods
```

See [../README.md](../README.md) for the rest.

## Develop

| File | Role |
| --- | --- |
| `hooks/register.tsx` | Hooks: agent spawns, tool calls, `/subagents`, drawing the row |
| `hooks/band.ts` | The row itself: palette, the tier ladder that fits it to the width, and `/subagents`'s text |
| `types/index.d.ts` | The mod's state contract |

```sh
claude plugin validate subagents
claude plugin test subagents
```
