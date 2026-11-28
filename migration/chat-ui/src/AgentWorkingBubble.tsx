import { StarLoader } from "./StarLoader";

/** Agent가 응답을 준비하는 동안 표시되는 말풍선 */
export function AgentWorkingBubble() {
  return (
    <div className="msg-block assistant-block agent-working-block">
      <div className="msg-wrap assistant">
        <div className="msg-row assistant">
          <div className="msg-bubble assistant agent-working-bubble">
            <StarLoader size={26} gap={12} speed={1.1} />
          </div>
        </div>
      </div>
    </div>
  );
}
