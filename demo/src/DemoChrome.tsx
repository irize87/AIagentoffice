import { useState } from "react";
import { fillPrompt, promptText, runAutoplay, stopAutoplay } from "./autoplay";
import { QUICK_PROMPTS } from "./scenarios";

export function DemoChrome() {
  const [running, setRunning] = useState(false);
  const [hint, setHint] = useState("");

  const play = () => {
    setHint("");
    setRunning(true);
    void runAutoplay().finally(() => setRunning(false));
  };

  const ask = async (id: string) => {
    const ok = await fillPrompt(promptText(id));
    setHint(ok ? "" : "캐릭터를 고르고 새 대화를 연 다음 버튼을 누르세요.");
  };

  return (
    <div className="demo-banner" role="note">
      <p className="demo-banner-text">
        시연용 데모입니다. AI 모델에 연결되지 않으며, 입력한 내용은 이 브라우저 안에만 있습니다.
        직원 <code>demo</code>/<code>demo</code>, 관리자 <code>admin</code>/<code>admin</code>
      </p>
      <div className="demo-banner-actions">
        {QUICK_PROMPTS.map((item) => (
          <button key={item.id} type="button" className="demo-banner-btn" onClick={() => void ask(item.id)}>
            {item.label}
          </button>
        ))}
        {running ? (
          <button
            type="button"
            className="demo-banner-btn demo-banner-btn-stop"
            onClick={() => {
              stopAutoplay();
              setRunning(false);
            }}
          >
            시연 멈추기
          </button>
        ) : (
          <button type="button" className="demo-banner-btn demo-banner-btn-play" onClick={play}>
            자동 시연
          </button>
        )}
      </div>
      {hint ? <p className="demo-banner-hint">{hint}</p> : null}
    </div>
  );
}
