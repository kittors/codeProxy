import { extractApiErrorCode, isApiClientError } from "@code-proxy/api-client";

/** 改密码、改用户名时当前密码填错了。后端用的是登录那个错误码，照登录的说法会变成「用户名或密码错误」。 */
export const isWrongCurrentPassword = (error: unknown): boolean =>
  isApiClientError(error) && extractApiErrorCode(error.payload) === "invalid_credentials";
