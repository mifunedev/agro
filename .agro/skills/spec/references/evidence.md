# Evidence

The Evidence part follows the Scope part. The Evidence part records the
reproduction before the change, the result after the change, and the root cause.
The design uses this evidence.

## Inputs

- The Scope part: the request, the findings, and the stories.
- A reproduction of the defect or of the current behavior.
- The `/agent-browser` skill for screenshots of a page.
- `.agro/skills/agent-browser/references/annotation.md` for the shape of an annotated screenshot.

## Method

1. Name the harness of the reproduction: the real components, their versions, and the driver. For example, write `agent-browser (Chrome 157)` for the driver.
2. Run the reproduction before the change.
3. Capture a screenshot of each defect with the `/agent-browser` skill. Annotate each screenshot as `.agro/skills/agent-browser/references/annotation.md` shows.
4. Write the root cause. Trace the defect through each layer. Cite each layer with a `file:line` or a probe result.
5. Run the same reproduction after the change.
6. Capture a screenshot of each result after the change, with the same steps and the same viewport.
7. Write one caption under each screenshot. The caption states the observed value, for example `the canvas is 782 of 787 px`.

The exemplar is `agro-console-herdr-clipboard/index.html` in ryaneggz/pages at
commit `f61359451389f15a9b9ff7fcc90a44aa57a64fbe`. The exemplar pairs each
"Before" screenshot with an "After" screenshot and gives the root cause of each
defect.

### Image rule

Each evidence image is a separate file next to the page in `.agro/tasks/<slug>/`.
The page refers to each image by a relative path, for example
`<img src="before-toast.png">`. Never embed an image as a `data:` URL. Never
refer to an image on a remote host.

If a change has no reproduction, omit the Evidence tab. The Scope part names the
Evidence part and the reason for the omission.

## Output

- One "Before" screenshot for each defect, with a caption.
- One "After" screenshot for each defect, with a caption.
- The root cause of each defect, with a citation for each layer.
- Each image as a sibling file of `spec.html` in `.agro/tasks/<slug>/`.

## Completion check

- Each "Before" screenshot has an "After" screenshot from the same steps.
- Each image loads from a relative path when the page opens from `.agro/tasks/<slug>/`.
- The root cause cites a `file:line` or a probe result for each layer.
- The page makes no request for an image on a remote host.
