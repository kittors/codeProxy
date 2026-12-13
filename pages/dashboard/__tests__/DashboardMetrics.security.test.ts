import { describe, expect, test } from "vitest";
import { createSparklineOption, formatThroughputTooltip } from "../DashboardMetrics";

describe("DashboardMetrics tooltip HTML escaping", () => {
  test("escapes tenant names and axis labels in throughput tooltip", () => {
    const html = formatThroughputTooltip([
      {
        axisValueLabel: '<svg onload="alert(1)">',
        marker: "<span>●</span>",
        seriesName: 'tenant"><img src=x onerror=alert(1)>',
        data: 12.345,
      },
    ]);

    expect(html).not.toContain("<svg");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;svg onload=&quot;alert(1)&quot;&gt;");
    expect(html).toContain("tenant&quot;&gt;&lt;img src=x onerror=alert(1)&gt;");
  });

  test("escapes axis labels in sparkline tooltip", () => {
    const option = createSparklineOption([{ label: "<script>bad()</script>", value: 9 }], "#3b82f6");
    const tooltip = option.tooltip as { formatter: (params: unknown) => string };
    const html = tooltip.formatter([{ axisValueLabel: "<script>bad()</script>", data: 9 }]);

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;bad()&lt;/script&gt;");
  });
});
