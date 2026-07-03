import { useState, useRef, useEffect } from "react";

// .env의 REACT_APP_API_URL을 읽음. 없으면 로컬 백엔드로 fallback (하드코딩 방지)
const API_URL = process.env.REACT_APP_API_URL || "http://localhost:8000";

// 채팅 기능(상태 + 로직)을 모아둔 커스텀 훅
// 화면(App.js)은 이 훅에서 값/함수를 받아다 쓰기만 하면 됨
// → 화면 디자인을 바꿔도 이 훅은 그대로 재사용 가능
export function useChat() {
  // messages 초기값: localStorage에 저장된 대화가 있으면 복원, 없으면 빈 배열
  // (새로고침해도 대화가 유지되도록 함)
  const [messages, setMessages] = useState(() => {
    const saved = localStorage.getItem("chat_messages");
    return saved ? JSON.parse(saved) : [];
  });

  // messages가 바뀔 때마다 localStorage에 저장 (새로고침 대비)
  useEffect(() => {
    localStorage.setItem("chat_messages", JSON.stringify(messages));
  }, [messages]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [maxHistory, setMaxHistory] = useState(10);
  // 어느 메시지의 출처가 펼쳐져 있는지 (메시지 index를 담음)
  const [openSources, setOpenSources] = useState(null);

  // 세션 ID - 탭이 열려있는 동안 유지, New Chat 시 새로 발급
  const sessionId = useRef(`session_${Date.now()}`);

  // 백엔드 /chat 호출 공통 처리 — 일반 질문(sendMessage)과 문서선택(selectDoc)이 함께 씀
  // userBubble: 화면에 먼저 띄울 사용자 메시지 / query: 백엔드로 보낼 질문
  // selectedDocId: 라우트 C 2단계에서 고른 문서 ID(일반 질문은 null)
  const submitToBackend = async (userBubble, query, selectedDocId) => {
    // 이전 대화이력을 백엔드 형식 [{role, content}]으로 변환(이번 질문 추가 전 상태 기준)
    // bot → assistant로 변환. 방금 띄운 userBubble은 query로 따로 가므로 history에서 제외됨.
    const history = messages.map((m) => ({
      role: m.role === "bot" ? "assistant" : "user",
      content: m.content,
    }));

    setMessages((prev) => [...prev, userBubble]);
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // query + history + max_history + selected_doc_id(라우트 C 2단계) 전송
        body: JSON.stringify({
          query: query,
          history: history,
          max_history: maxHistory,
          selected_doc_id: selectedDocId,
        }),
      });

      const data = await res.json();

      // 봇 메시지로 추가 (answer 본문 + sources/chunks + candidateDocs를 함께 저장)
      // candidateDocs: 라우트 C 1단계 후보 문서(있으면 App.js가 선택 버튼으로 렌더)
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          content: data.answer,
          elapsed: data.elapsed_sec,
          sources: data.sources,
          chunks: data.retrieved_chunks,
          candidateDocs: data.candidate_docs,
        },
      ]);
    } catch (e) {
      console.error("에러 내용:", e);
      setMessages((prev) => [...prev, { role: "bot", content: "서버 연결 실패" }]);
    } finally {
      setLoading(false);
    }
  };

  // AI 응답 생성 함수 - 입력창의 질문을 보냄(일반 질문, 문서선택 아님 → selected_doc_id=null)
  const sendMessage = () => {
    if (!input.trim()) return;
    const q = input;
    setInput("");
    submitToBackend({ role: "user", content: q }, q, null);
  };

  // 라우트 C 2단계 - 후보 문서 클릭 시 호출. 고른 문서로 체크리스트를 요청한다.
  // docLabel: 화면 표시용 문서명 / originalQuery: 후보를 유발한 원 질문(재전송)
  const selectDoc = (docId, docLabel, originalQuery) => {
    submitToBackend(
      { role: "user", content: `📄 ${docLabel} 선택` },
      originalQuery || docLabel,
      docId,
    );
  };

  // New Chat: 화면 초기화 + localStorage 비움 + 새 세션 ID 발급 (이전 대화와 완전히 분리)
  const startNewChat = () => {
    setMessages([]);
    localStorage.removeItem("chat_messages");   // 저장된 대화도 삭제 (새로고침해도 안 되살아나게)
    sessionId.current = `session_${Date.now()}`;
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") sendMessage();
  };

  // 화면(App.js)에서 쓸 값과 함수를 한 묶음으로 반환
  return {
    messages,
    input, setInput,
    loading,
    maxHistory, setMaxHistory,
    openSources, setOpenSources,
    sendMessage,
    selectDoc,
    startNewChat,
    handleKeyDown,
  };
}