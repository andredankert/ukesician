from __future__ import annotations

from .chart import ChartChord, WhisperWord
from .music import norm_token, token_score


def align(chart_tokens: list[str], whisper: list[WhisperWord]) -> list[int | None]:
    n, m = len(chart_tokens), len(whisper)
    if n == 0:
        return []
    if m == 0:
        return [None] * n

    NEG = -1e9
    dp = [[NEG] * (m + 1) for _ in range(n + 1)]
    bt = [[(0, 0, "")] * (m + 1) for _ in range(n + 1)]
    dp[0][0] = 0.0
    gap_c, gap_w = -0.45, -0.12

    for j in range(1, m + 1):
        dp[0][j] = dp[0][j - 1] + gap_w
        bt[0][j] = (0, j - 1, "W")
    for i in range(1, n + 1):
        dp[i][0] = dp[i - 1][0] + gap_c
        bt[i][0] = (i - 1, 0, "C")

    for i in range(1, n + 1):
        ct = chart_tokens[i - 1]
        for j in range(1, m + 1):
            match = dp[i - 1][j - 1] + token_score(ct, whisper[j - 1].token)
            skip_c = dp[i - 1][j] + gap_c
            skip_w = dp[i][j - 1] + gap_w
            best, prev = match, (i - 1, j - 1, "M")
            if skip_c > best:
                best, prev = skip_c, (i - 1, j, "C")
            if skip_w > best:
                best, prev = skip_w, (i, j - 1, "W")
            dp[i][j] = best
            bt[i][j] = prev

    i, j = n, m
    mapping: dict[int, int] = {}
    while i > 0 or j > 0:
        pi, pj, kind = bt[i][j]
        if kind == "M":
            mapping[i - 1] = j - 1
        if (i, j) == (pi, pj):
            break
        i, j = pi, pj
    return [mapping.get(k) for k in range(n)]


def align_section(
    chords: list[ChartChord],
    whisper: list[WhisperWord],
    t0: float,
    t1: float,
) -> tuple[int, int]:
    tokens: list[str] = []
    owners: list[tuple[int, int]] = []
    for ci, ch in enumerate(chords):
        ch.word_times = []
        for wi, w in enumerate(ch.words):
            tokens.append(norm_token(w))
            owners.append((ci, wi))

    window = [w for w in whisper if t0 - 0.5 <= w.start <= t1 + 0.5]
    mapping = align(tokens, window)
    matched = 0
    buckets: dict[int, list[tuple[str, float, float] | None]] = {
        ci: [None] * len(chords[ci].words) for ci in range(len(chords))
    }
    for ti, mi in enumerate(mapping):
        ci, wi = owners[ti]
        if mi is None:
            continue
        ww = window[mi]
        buckets[ci][wi] = (chords[ci].words[wi], ww.start, ww.end)
        matched += 1

    for ci, ch in enumerate(chords):
        ch.word_times = [x for x in buckets[ci] if x is not None]  # type: ignore
        if ch.word_times:
            ch.start_s = ch.word_times[0][1]
    return matched, len(tokens)


def fill_word_times_with_interpolation(ch: ChartChord) -> None:
    if not ch.words:
        ch.word_times = []
        return
    if len(ch.word_times) >= len(ch.words):
        ch.word_times = ch.word_times[: len(ch.words)]
        return
    if not ch.word_times:
        return

    from .music import norm_token as nt

    known: dict[int, tuple[float, float]] = {}
    used = list(ch.word_times)
    ui = 0
    for i, w in enumerate(ch.words):
        if ui < len(used) and nt(used[ui][0]) == nt(w):
            known[i] = (used[ui][1], used[ui][2])
            ui += 1

    t0, t1 = used[0][1], used[-1][2]
    if not known:
        step = max(0.08, (t1 - t0) / len(ch.words))
        ch.word_times = [(w, t0 + i * step, t0 + (i + 1) * step) for i, w in enumerate(ch.words)]
        return

    result: list[tuple[str, float, float]] = []
    for i, w in enumerate(ch.words):
        if i in known:
            result.append((w, known[i][0], known[i][1]))
            continue
        prev_i = next((j for j in range(i - 1, -1, -1) if j in known), None)
        next_i = next((j for j in range(i + 1, len(ch.words)) if j in known), None)
        if prev_i is not None and next_i is not None:
            prev, nxt = known[prev_i], known[next_i]
            n = next_i - prev_i
            start = prev[1] + (nxt[0] - prev[1]) * ((i - prev_i) / n)
            end = prev[1] + (nxt[0] - prev[1]) * ((i + 1 - prev_i) / n)
            result.append((w, start, max(start + 0.06, end)))
        elif prev_i is not None:
            start = known[prev_i][1] + 0.12 * (i - prev_i)
            result.append((w, start, start + 0.15))
        elif next_i is not None:
            start = known[next_i][0] - 0.15 * (next_i - i)
            result.append((w, start, start + 0.15))
        else:
            result.append((w, t0, t1))
    ch.word_times = result


def place_on_grid(chords: list[ChartChord], t0: float, t1: float) -> None:
    n = len(chords)
    if n == 0:
        return
    span = max(0.5, t1 - t0)
    step = span / n
    for i, ch in enumerate(chords):
        start = t0 + i * step
        end = t0 + (i + 1) * step
        ch.start_s = start
        if ch.words:
            wstep = (end - start) / len(ch.words)
            ch.word_times = [
                (w, start + j * wstep, start + (j + 1) * wstep) for j, w in enumerate(ch.words)
            ]
        else:
            ch.word_times = []


def interpolate_missing(chart: list[ChartChord], bar_s: float) -> None:
    for i, ch in enumerate(chart):
        if ch.word_times:
            ch.start_s = ch.word_times[0][1]
            continue
        if ch.start_s is not None:
            continue
        prev = next((chart[j].start_s for j in range(i - 1, -1, -1) if chart[j].start_s is not None), None)
        nxt = None
        for j in range(i + 1, len(chart)):
            if chart[j].word_times:
                nxt = chart[j].word_times[0][1]
                break
            if chart[j].start_s is not None:
                nxt = chart[j].start_s
                break
        if prev is not None and nxt is not None:
            k0 = i
            while k0 > 0 and not chart[k0 - 1].word_times and chart[k0 - 1].start_s is None:
                k0 -= 1
            k1 = i
            while k1 + 1 < len(chart) and not chart[k1 + 1].word_times and chart[k1 + 1].start_s is None:
                k1 += 1
            n = k1 - k0 + 1
            span = max(0.4, nxt - prev)
            step = span / (n + 1)
            for k in range(k0, k1 + 1):
                chart[k].start_s = prev + step * (k - k0 + 1)
        elif prev is not None:
            ch.start_s = prev + bar_s
        elif nxt is not None:
            ch.start_s = max(0.0, nxt - bar_s)
        else:
            ch.start_s = 0.0


def align_chart_to_whisper(
    chart: list[ChartChord],
    whisper: list[WhisperWord],
    duration_s: float,
    bpm: float,
) -> tuple[int, int]:
    """
    Align chart lyrics to whisper. Uses per-section windows when section_ids vary,
    otherwise one global pass over the singing region.
    """
    bar_s = (60.0 / bpm) * 4
    total_m = total_t = 0

    # Intro pads before first lyric
    first_lyric_i = next((i for i, c in enumerate(chart) if c.words), None)
    singing_start = next((w.start for w in whisper if w.start >= 1.0), 0.0)
    if first_lyric_i is not None and first_lyric_i > 0:
        intro = chart[:first_lyric_i]
        # first singing word for this chart
        if chart[first_lyric_i].words:
            # temporary: use first whisper near expected
            t_end = singing_start if singing_start > 2 else max(4.0, duration_s * 0.05)
            place_on_grid(intro, 0.0, t_end)

    by_section: dict[str, list[ChartChord]] = {}
    for ch in chart:
        by_section.setdefault(ch.section_id, []).append(ch)

    multi = len(by_section) > 1
    if multi:
        # Estimate windows from first/last whisper match attempt globally first
        # Simple: divide duration by section order of appearance
        order: list[str] = []
        for ch in chart:
            if ch.section_id not in order:
                order.append(ch.section_id)
        # Find approx starts via lyric anchors
        for idx, sid in enumerate(order):
            chords = by_section[sid]
            if sid == "intro" or (chords and not any(c.words for c in chords)):
                continue
            # window between neighbors
            t0 = 0.0 if idx == 0 else duration_s * (idx / len(order)) - 2
            t1 = duration_s if idx == len(order) - 1 else duration_s * ((idx + 1) / len(order)) + 2
            # Refine with first chart word search in whisper
            first_words = []
            for c in chords:
                first_words.extend(c.words[:2])
            if first_words:
                target = norm_token(first_words[0])
                for w in whisper:
                    if token_score(target, w.token) >= 2.4:
                        t0 = max(0.0, w.start - 1.5)
                        break
            m, t = align_section(chords, whisper, max(0.0, t0), min(duration_s, t1 + 8))
            total_m += m
            total_t += t
            for ch in chords:
                fill_word_times_with_interpolation(ch)
            print(f"  section {sid:10} aligned {m}/{t}")
    else:
        # single section — skip subscribe-like tail
        w_end = len(whisper)
        for i, w in enumerate(whisper):
            if w.token in {"dont", "forget", "subscribe", "like", "comment"} and w.start > duration_s * 0.85:
                w_end = i
                break
        singing = whisper[:w_end]
        # drop leading silence
        w_start = 0
        while w_start < len(singing) and singing[w_start].start < 1.0:
            w_start += 1
        # align all lyric chords together
        lyric_chords = [c for c in chart if c.words]
        if lyric_chords:
            t0 = singing[w_start].start if w_start < len(singing) else 0.0
            t1 = singing[-1].end if singing else duration_s
            m, t = align_section(lyric_chords, whisper, t0 - 1, t1 + 1)
            total_m += m
            total_t += t
            for ch in lyric_chords:
                fill_word_times_with_interpolation(ch)
            print(f"  aligned {m}/{t} lyric words")

    interpolate_missing(chart, bar_s)

    last = 0.0
    for ch in chart:
        if ch.start_s is None:
            ch.start_s = last + 0.05
        if ch.start_s < last:
            ch.start_s = last + 0.05
        last = ch.start_s

    return total_m, total_t
