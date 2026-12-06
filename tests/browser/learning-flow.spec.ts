import { test, expect } from "@playwright/test";
import {
  checkpoints,
  answerText,
} from "../../apps/web/src/prediction-model.js";
async function login(page: any) {
  await page.request.post("/api/auth/google", {
    headers: { origin: "http://127.0.0.1:5173" },
    data: { credential: "integration-test-token" },
  });
}
test("concept, prediction and editor have separate URLs; back, forward and refresh restore answers and code", async ({
  page,
}) => {
  await login(page);
  await page.goto("/learn/binary-search/concept");
  await expect(
    page.getByRole("heading", { name: "기본 개념", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".example-animation img")).toHaveJSProperty(
    "naturalWidth",
    960,
  );
  await expect(
    page.getByRole("heading", { name: "내가 만드는 다음 상태" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "다음 상태 예측하기", exact: true })
    .click();
  await expect(page).toHaveURL(/\/learn\/binary-search\/predict\/1$/);
  await expect(
    page.getByRole("button", { name: "정답 확인", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "2 · 인덱스 0", exact: true }).click();
  await page.getByRole("button", { name: "정답 확인", exact: true }).click();
  await expect(
    page.getByText("다시 생각해 보세요.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "다음 단계", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "34 · 인덱스 5", exact: true })
    .click();
  await page.getByRole("button", { name: "정답 확인", exact: true }).click();
  await expect(page.getByText("정답이에요!", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "다음 단계", exact: true }).click();
  await expect(page).toHaveURL(/predict\/2$/);
  await page.goBack();
  await expect(page).toHaveURL(/predict\/1$/);
  await expect(page.getByText("정답이에요!", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("정답이에요!", { exact: true })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/predict\/2$/);
  await page.getByRole("link", { name: "03 코드 작성" }).click();
  await expect(page.getByText("main.py", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/learn\/binary-search\/code\?record=/);
  const url = page.url();
  const before = (await (await page.request.get("/api/records")).json()).records
    .length;
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "권장 코드 불러오기" }).click();
  await page.goBack();
  await expect(page).toHaveURL(/predict\/2$/);
  await page.goForward();
  await expect(page.getByText("main.py", { exact: true })).toBeVisible();
  const saved = await (
    await page.request.get(
      `/api/records/${new URL(page.url()).searchParams.get("record")}`,
    )
  ).json();
  expect(saved.source).toContain("while left <= right");
  await page.reload();
  await expect(page.getByText("main.py", { exact: true })).toBeVisible();
  expect(page.url()).toBe(url);
  expect(
    (await (await page.request.get("/api/records")).json()).records.length,
  ).toBe(before);
  await page.getByRole("link", { name: "01 개념 이해" }).click();
  await page.goBack();
  await expect(page.getByText("main.py", { exact: true })).toBeVisible();
});
test("graph and tree nodes accept mouse and keyboard answers; advanced state fields can be checked", async ({
  page,
}) => {
  await login(page);
  for (const topic of [
    "bfs",
    "tree",
    "lca",
    "geometry",
    "fft",
    "segment-tree",
  ]) {
    const q = checkpoints(topic)[0];
    await page.goto(`/learn/${topic}/predict/1`);
    if (["bfs", "tree"].includes(topic)) {
      const node = page.locator(
        `[aria-label="다음 상태 선택"] .diagram-node[data-node-id="${q.answer}"]`,
      );
      if (topic === "bfs") await node.click();
      else await node.press("Enter");
    } else
      await page
        .getByRole("textbox", { name: "다음 상태의 값" })
        .fill(answerText(q.answer));
    await page.getByRole("button", { name: "정답 확인", exact: true }).click();
    await expect(page.getByText("정답이에요!", { exact: true })).toBeVisible();
    for (const width of [1440, 412]) {
      await page.setViewportSize({ width, height: 1000 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.screenshot({
      path: `test-results/prediction-${topic}.png`,
      fullPage: true,
    });
  }
});
test("dragging edits the bubble prediction answer and leaves the question in index order", async ({
  page,
}) => {
  await login(page);
  await page.goto("/learn/bubble-sort/predict/1");
  const current = page.getByRole("img", { name: "배열 인덱스와 포인터" });
  const diagram = page.getByRole("img", { name: "예측할 배열 순서" });
  const input = page.getByRole("textbox", { name: "다음 상태의 값" });
  const first = diagram.getByRole("button", { name: /^8 ·/ });
  const second = diagram.getByRole("button", { name: /^7 ·/ });
  const third = diagram.getByRole("button", { name: /^6 ·/ });
  const firstSlot = await first.getAttribute("transform");
  const secondSlot = await second.getAttribute("transform");
  const thirdSlot = await third.getAttribute("transform");
  await second.evaluate(
    (node, endpoints) => {
      const recordPosition = () => {
        const transform = node.getAttribute("transform");
        if (transform && !endpoints.includes(transform))
          node.setAttribute("data-test-interpolated", "true");
      };
      new MutationObserver(recordPosition).observe(node, {
        attributeFilter: ["transform"],
      });
    },
    [firstSlot, secondSlot],
  );
  const drag = async () => {
    await first.scrollIntoViewIfNeeded();
    const start = (await first.boundingBox())!;
    const end = (await third.boundingBox())!;
    const position = () =>
      first.evaluate((node: SVGGElement) => {
        const matrix = node.transform.baseVal.getItem(0).matrix;
        return {
          x: matrix.e,
          y: matrix.f,
          scale: node.ownerSVGElement!.getScreenCTM()!.a,
        };
      });
    const initial = await position();
    await page.mouse.move(
      start.x + start.width / 2,
      start.y + start.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      start.x + start.width / 2 + 20,
      start.y + start.height / 2 + 20,
    );
    await expect(first).toHaveClass(/dragging/);
    const dragged = await position();
    expect((dragged.x - initial.x) * initial.scale).toBeCloseTo(20, 0);
    expect((dragged.y - initial.y) * initial.scale).toBeCloseTo(20, 0);
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
      steps: 6,
    });
    await expect(second).toHaveAttribute("transform", firstSlot!);
    await expect(third).toHaveAttribute("transform", secondSlot!);
  };
  await drag();
  await expect(second).toHaveAttribute("data-test-interpolated", "true");
  await diagram.dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  await expect(first).toHaveAttribute("transform", firstSlot!);
  await expect(second).toHaveAttribute("transform", secondSlot!);
  await expect(third).toHaveAttribute("transform", thirdSlot!);
  await expect(input).toHaveValue("");

  await drag();
  await page.mouse.up();
  await expect(first).toHaveAttribute("transform", thirdSlot!);
  await expect(input).toHaveValue("[7,6,8,5,4,3,2,1]");
  await expect(first).toHaveAccessibleName(/\[2\]/);
  await first.press("ArrowLeft");
  await expect(input).toHaveValue("[7,8,6,5,4,3,2,1]");
  await expect(current.getByRole("button")).toHaveCount(0);
  await expect(current.locator(".diagram-node > text:first-of-type")).toHaveText(
    ["8", "7", "6", "5", "4", "3", "2", "1"],
  );
  await page.getByRole("button", { name: "정답 확인" }).click();
  await expect(page.getByText("정답이에요!", { exact: true })).toBeVisible();
});

for (const topic of ["bubble-sort", "binary-search"]) {
  test(`moving a block changes the input and next step in ${topic}`, async ({ page }) => {
    await login(page);
    await page.goto(`/learn/${topic}/concept`);
    await page.getByRole("tab", { name: "단계별 예제" }).click();
    await page.getByText("입력값 직접 바꾸기", { exact: true }).click();
    const values = page.getByLabel("예제 값", { exact: true });
    const binary = topic === "binary-search";
    await values.fill(binary ? "1, 2, 3" : "2, 1");
    if (binary) await page.getByLabel("예제 목표").fill("2");
    await page.getByRole("button", { name: "예제 적용 · 처음부터" }).click();
    const next = page.getByRole("button", { name: "다음 단계", exact: true });
    if (binary) await next.click();
    const board = page.getByRole("img", { name: "배열 인덱스와 포인터" });
    const two = board.getByRole("button", { name: /^2 ·/ });
    await two.press(binary ? "ArrowLeft" : "ArrowRight");
    await expect(values).toHaveValue(binary ? "2, 1, 3" : "1, 2");
    await expect(two).toHaveAccessibleName(binary ? /\[0\]/ : /\[1\]/);
    await expect(page.getByText("초기 상태", { exact: true })).toBeVisible();
    await next.click();
    if (binary) {
      await expect(board.locator(".diagram-node > text:first-of-type")).toHaveText(["1", "2", "3"]);
      await next.click();
      await expect(two).toHaveAccessibleName(/\[1\].*mid/);
    } else {
      await expect(page.getByText("정렬 완료", { exact: true })).toBeVisible();
      await expect(board.locator(".diagram-node > text:first-of-type")).toHaveText(["1", "2"]);
    }
  });
}

test("all prediction steps are solvable without leaking next-state explanations; mobile never creates a code record", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 412, height: 900 });
  const questions = checkpoints("binary-search");
  await page.goto("/learn/binary-search/predict/1");
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    await page
      .getByRole("button", {
        name: q.choices!.find((c) => c.value === q.answer)!.label,
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: "정답 확인", exact: true }).click();
    await expect(page.getByText("정답이에요!", { exact: true })).toBeVisible();
    if (i < questions.length - 1)
      await page
        .getByRole("button", { name: "다음 단계", exact: true })
        .click();
  }
  await expect(
    page.getByRole("button", { name: "학습 완료 · 목록으로" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "03 코드 작성" })).toHaveCount(0);
  const before = (await (await page.request.get("/api/records")).json()).records
    .length;
  await page.goto("/learn/binary-search/code");
  await expect(
    page.getByRole("heading", { name: "코드 작성은 PC 웹에서 이용해 주세요" }),
  ).toBeVisible();
  expect(
    (await (await page.request.get("/api/records")).json()).records.length,
  ).toBe(before);
});
test("unknown paths and invalid topics have recovery; authentication preserves deep links", async ({
  page,
}) => {
  await page.goto("/learn/bfs/predict/2");
  await expect(
    page.getByText("Google 로그인이 아직 연결되지 않았어요."),
  ).toBeVisible();
  await login(page);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: /현재 상태 · 2/ }),
  ).toBeVisible();
  for (const path of [
    "/missing",
    "/learn/missing/concept",
    "/learn/bfs/predict/0",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "페이지를 찾을 수 없어요" }),
    ).toBeVisible();
  }
  await page.goto("/learn/bfs/predict/999");
  await expect(
    page.getByRole("heading", { name: "존재하지 않는 학습 단계예요" }),
  ).toBeVisible();
});
