import {
  IDENTITY_DISPLAY_NAME_MAX_BYTES,
  IDENTITY_USERNAME_MAX_BYTES,
  normalizeUsername,
  utf8ByteLength,
} from "@code-proxy/domain";

export {
  IDENTITY_DISPLAY_NAME_MAX_BYTES,
  IDENTITY_USERNAME_MAX_BYTES,
  normalizeUsername,
  utf8ByteLength,
};

export type PasswordMode = "auto" | "manual";

/** 可以分配的一个角色：名字加一句话说明，选的人不用先去角色页查它能干什么。 */
export type RoleOption = { value: string; label: string; description: string };

export type CreateUserForm = {
  username: string;
  displayName: string;
  passwordMode: PasswordMode;
  password: string;
  roleIds: string[];
};

export const emptyCreateUserForm = (): CreateUserForm => ({
  username: "",
  displayName: "",
  passwordMode: "auto",
  password: "",
  roleIds: [],
});
