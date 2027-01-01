import { describe, expect, test } from "vitest";
import { digitsOf } from "../CodeCells";
import { looksLikeEmail, suggestEmail } from "../emailAddress";

describe("email address", () => {
  test.each(["a@b.co", " Ann.Lee+x@mail.example.com ", "张@例子.中国"])("accepts %s", (value) => {
    expect(looksLikeEmail(value)).toBe(true);
  });

  test.each(["", "ann", "ann@", "ann@host", "a b@c.com", "a@b..com", "a@@b.com"])("rejects %j", (value) => {
    expect(looksLikeEmail(value)).toBe(false);
  });

  test.each([
    ["ann@gmial.com", "ann@gmail.com"],
    ["ann@gmai.com", "ann@gmail.com"],
    ["Ann@outlok.com", "Ann@outlook.com"],
    ["ann@gmail.con", "ann@gmail.com"],
    ["ann@example.con", "ann@example.com"],
  ])("offers a fix for %s", (typed, fixed) => {
    expect(suggestEmail(typed)).toBe(fixed);
  });

  // 只差一个字母的真实域名不能劝人改掉。
  test.each(["ann@gmail.com", "ann@mail.com", "ann@ymail.com", "ann@example.com", "ann@qq.com", "ann"])(
    "leaves %s alone",
    (typed) => {
      expect(suggestEmail(typed)).toBe("");
    },
  );
});

describe("digitsOf", () => {
  test.each([
    ["123456", "123456"],
    ["123 456", "123456"],
    ["１２３４５６", "123456"],
    ["你的验证码是 048213，10 分钟内有效", "048213"],
    ["12", "12"],
    ["no digits", ""],
  ])("reads %j as %j", (raw, digits) => {
    expect(digitsOf(raw)).toBe(digits);
  });
});
