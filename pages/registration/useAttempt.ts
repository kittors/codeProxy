import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@code-proxy/ui";
import { describeFailure } from "./failures";

/** 存一项设置：存上了给 true；没存上时，和哪个输入框有关就写在它下面，和输入框无关的弹提示。 */
export function useAttempt() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [wrong, setWrong] = useState<{ field: string; message: string } | null>(null);
  const attempt = useCallback(
    async (run: () => Promise<unknown>): Promise<boolean> => {
      setWrong(null);
      try {
        await run();
        return true;
      } catch (error) {
        const failure = describeFailure(t, error);
        if (failure.field) setWrong({ field: failure.field, message: failure.message });
        else
          notify({
            type: "error",
            message: t("registration.save_failed", { message: failure.message }),
          });
        return false;
      }
    },
    [notify, t],
  );
  const reject = useCallback((field: string, message: string) => setWrong({ field, message }), []);
  const clear = useCallback(() => setWrong(null), []);
  const errorOf = (field: string) => (wrong?.field === field ? wrong.message : undefined);
  return { attempt, reject, clear, errorOf };
}
