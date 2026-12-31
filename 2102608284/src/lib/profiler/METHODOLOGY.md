# Deterministic Profiling Engine — Methodology

The profiling engine in `src/lib/profiler/profiler.ts` is **100% deterministic pure TypeScript** and has **zero dependency on Gemini AI or any network call**. Given the same CSV input, it always produces the exact same numbers.

---

## 1. Missing Value Detection

Before calculating statistics or inferring types, every cell is trimmed and lowercased. A cell counts as **missing** if it matches any of these tokens:

`""` (empty), `"null"`, `"n/a"`, `"na"`, `"none"`, `"nan"`, `"undefined"`, `"-"`, `"--"`

- **`totalValues`** = total rows in the dataset (`nonNullCount + missingCount`)
- **`missingPct`** = `(missingCount / totalValues) × 100` (rounded to 1 decimal place)

---

## 2. How Data Types Are Inferred

For each column, the engine inspects all **non-missing** values in priority order:

| Priority | Type | Rule |
| :---: | :--- | :--- |
| 0 | `empty` | `nonNullCount === 0` (100% missing) |
| 1 | `email` | ≥ 70% match standard email regex |
| 2 | `url` | ≥ 70% match `http(s)://...` URL regex |
| 3 | `date` | ≥ 75% match ISO (`YYYY-MM-DD`) or slash (`DD/MM/YYYY`) date format and parse validly |
| 4 | `boolean` | ≥ 75% are `true`, `false`, `yes`, or `no` |
| 5 | `integer` | ≥ 75% are numeric **and** all numeric values are whole numbers |
| 6 | `float` | ≥ 75% are numeric (integers + decimals combined; commas stripped for values like `1,200.50`) |
| 7 | `mixed` | 2 or more incompatible primitive families coexist (e.g., `integer` + `text`) and no single type meets ≥ 75% |
| 8 | `categorical` | `nonNullCount >= 4`, `uniqueRatio <= 0.60`, (`uniqueCount <= 15` or `uniqueRatio <= 0.35`), and average length ≤ 40 chars |
| 9 | `text` | Fallback for IDs, free-text notes, and high-cardinality strings |

### Special Column Flags
- **`isEmpty`:** True when `nonNullCount === 0`.
- **`isConstant`:** True when `uniqueCount === 1 && nonNullCount > 0`.
- **`isMixedType`:** True when 2+ incompatible type families appear (`integer` and `float` are grouped together as compatible `numeric` values).
- **`invalidCount` / `invalidExamples`:** For typed columns (`integer`, `float`, `boolean`, `date`, `email`, `url`), counts non-missing values that did **not** match the inferred type (e.g., `"oops"` inside a mostly numeric column, or `"invalid-email"` in an email column).

---

## 3. How Column & Dataset Statistics Are Calculated

- **Unique values (`uniqueCount`):** Size of exact trimmed string set across non-missing values.
- **Unique % (`uniquePct`):** `(uniqueCount / nonNullCount) × 100`.
- **Duplicate frequency (`duplicateValueCount`):** `nonNullCount - uniqueCount` (how many non-null entries repeat an already seen value in that column).
- **Duplicate frequency % (`duplicateValuePct`):** `(duplicateValueCount / nonNullCount) × 100`.
- **Most frequent values (`topValues`):** Top 8 values sorted by descending count with share percentage.
- **Text length (`minLength`, `maxLength`):** Shortest and longest character length across non-missing strings.
- **Numeric stats (`numericStats` — for `integer` and `float`):**
  - Parsed only from valid numeric values (ignoring invalid text tokens so one bad row does not produce `NaN`).
  - **`min`**, **`max`**, **`sum`**
  - **`mean` ($\mu$):** $\frac{1}{n}\sum_{i=1}^{n} x_i$
  - **`median`:** Middle value of sorted numbers (average of the two middle values when $n$ is even).
  - **Population standard deviation ($\sigma$):** $\sqrt{\frac{1}{n}\sum_{i=1}^{n}(x_i - \mu)^2}$
  - **Histogram:** Up to 8 equal-width bins between `min` and `max`.
- **Date range (`dateStats` — for `date`):**
  - **`minDate`**, **`maxDate`** (ISO `YYYY-MM-DD`)
  - **`spanDays`:** Rounded number of days between `minDate` and `maxDate`.
- **Dataset-level duplicate rows (`duplicateRowCount`):**
  - Each row is serialized as a trimmed array of column values. Any row whose signature appeared earlier counts as a duplicate, and up to 10 samples are returned with their 1-based `rowNumber` and `duplicateOfRow`.

---

## 4. Quality Score Formula (0–100)

$$\text{Overall Score} = 0.55 \times \text{Completeness} + 0.25 \times \text{Uniqueness} + 0.20 \times \text{Consistency}$$

- **Completeness:** `100 - missingPct` (across all cells)
- **Uniqueness:** `100 - duplicateRowPct` (dataset-level duplicate rows)
- **Consistency:** Average `typeConfidence` across all columns
- **Grades:** A (≥ 90), B (≥ 80), C (≥ 70), D (≥ 60), F (< 60)
