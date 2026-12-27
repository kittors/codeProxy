/** 面板和 API 在同一个域名下：接入地址就是当前域名加 /v1。 */
export const resolveApiBaseUrl = (): string => `${window.location.origin}/v1`;
