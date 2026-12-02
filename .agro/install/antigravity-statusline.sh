#!/usr/bin/env bash
set -u

input=$(cat)

parsed=$(
  jq -r '
    def non_empty:
      if (type == "string") and (length > 0) then . else null end;

    def as_obj:
      if type == "object" then . else {} end;

    def norm_effort($name; $eff):
      if ($eff | length) == 0 then
        $name
      else
        ($name | sub(" \\(" + $eff + "\\)$"; ""; "i")) + " · " + $eff
      end;

    def reset_epoch:
      (if (.reset_time | type) == "string" then
        (.reset_time | sub("\\.[0-9]+Z$"; "Z") | fromdateiso8601?)
      else
        null
      end)
      // (if (.reset_in_seconds | type) == "number" then (now + .reset_in_seconds | floor) else null end);

    def used_pct:
      (((1 - .remaining_fraction) * 100) + 1e-9 | floor | if . < 0 then 0 elif . > 100 then 100 else . end);

    def family_regex($m):
      ($m | ascii_downcase) as $lc
      | if ($lc | test("gemini")) then "gemini"
        elif ($lc | test("claude")) then "claude"
        elif ($lc | test("gpt|openai")) then "gpt|openai"
        else ""
        end;

    def quota_meta($k; $fam):
      ($k | ascii_downcase) as $lc
      | (if ($fam | length) > 0 then ($lc | sub("^(" + $fam + ")[-_]+"; "")) else $lc end) as $short
      | if ($short | test("^(5h|five[-_]?hour)$")) then
          {label: "5h", rank: 1, show_reset: false}
        elif ($short | test("^(weekly|7d|seven[-_]?day)$")) then
          {label: "7d", rank: 2, show_reset: true}
        elif ($short | test("[-_](5h|five[-_]?hour)$")) then
          {label: ($short | sub("[-_](5h|five[-_]?hour)$"; " 5h")), rank: 1, show_reset: false}
        elif ($short | test("[-_](weekly|7d|seven[-_]?day)$")) then
          {label: ($short | sub("[-_](weekly|7d|seven[-_]?day)$"; " 7d")), rank: 2, show_reset: true}
        else
          {label: $short, rank: 3, show_reset: ((if (.reset_in_seconds | type) == "number" then .reset_in_seconds else 0 end) > 86400)}
        end;

    as_obj
    | ((.model | as_obj | (.display_name | non_empty) // (.id | non_empty)) // "Antigravity") as $raw_model
    | ((.model | as_obj | .effort | non_empty) // "") as $effort
    | norm_effort($raw_model; $effort) as $model
    | ((.context_window | as_obj | .used_percentage | if type == "number" then . else null end) // 0 | round | tostring) as $pct
    | ((.workspace | as_obj | .current_dir | non_empty) // (.cwd | non_empty) // "") as $dir
    | (
        ((.quota | as_obj) | to_entries
          | map(select((.value | type == "object") and (.value.disabled != true) and (.value.remaining_fraction | type == "number")))
        ) as $all_q
        | family_regex($raw_model) as $fam
        | (if ($fam | length) > 0 then ($all_q | map(select(.key | ascii_downcase | test($fam)))) else [] end) as $fam_q
        | (if ($fam_q | length) > 0 then {items: $fam_q, matched: $fam} else {items: $all_q, matched: ""} end) as $sel
        | $sel.items
        | map(
            .key as $k
            | .value
            | quota_meta($k; $sel.matched) as $meta
            | {
                rank: $meta.rank,
                key: $k,
                text: (
                  "\($meta.label) \(used_pct)%"
                  + (if $meta.show_reset then ((reset_epoch | numbers | " ↻ " + strflocaltime("%a %b %-d %H:%M")) // "") else "" end)
                )
              }
          )
        | sort_by(.rank, .key)
        | map(" > " + .text)
        | join("")
      ) as $usage
    | [$model, $pct, $usage, $dir] | join("\u001f")
  ' <<<"$input" 2>/dev/null
) || parsed=$'Antigravity\x1f0\x1f\x1f'

IFS=$'\x1f' read -r model pct usage dir <<<"$parsed"
model="${model:-Antigravity}"
pct="${pct:-0}"

branch=""
git_cmd=(git)
[ -n "${dir:-}" ] && [ -d "$dir" ] && git_cmd=(git -C "$dir")
if "${git_cmd[@]}" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  branch=$("${git_cmd[@]}" branch --show-current 2>/dev/null || true)
  [ -n "$branch" ] || branch=$("${git_cmd[@]}" rev-parse --short HEAD 2>/dev/null || echo detached)
fi

if [ -n "$branch" ]; then
  printf '[%s] %s%% context%s > %s\n' "$model" "$pct" "$usage" "$branch"
else
  printf '[%s] %s%% context%s\n' "$model" "$pct" "$usage"
fi
