"""
route_c.py
라우트 C 노드 — 선택된 문서(selected_doc_id)에서 의무 요구사항을 추출해 체크리스트 생성.
'검색'이 아니라 '문서 전체 추출'이라는 점이 라우트 A와 다르다(질문이 아니라 doc_id로 동작).

알맹이는 추출기 generate_checklist(doc_id)를 호출만 한다.
주의: generate_checklist는 gpt-5-mini를 호출해 문서당 수 분이 걸리는 무거운 작업이다.
"""
from data_processing.example_generate_checklist import generate_checklist
from backend.pipeline import retrieve   # 자연어 진입 시 질문→문서 검색(route_a와 동일 함수 재사용)


def route_c_node(state) -> dict:
    """
    선택된 문서에서 의무 요구사항을 추출해 체크리스트를 생성한다(Compliance Validator).

    - selected_doc_id가 없으면 질문으로 검색해 1등 문서를 자동 선택한다(자연어 진입).
      검색으로도 문서를 못 정하면 추출기를 부르지 않고 no_doc_selected로 단락한다
      (generate_checklist가 무거운 LLM 호출이라 불필요한 실행을 미리 막음).
    - 추출기 status(complete_verified / complete_with_review / partial / failed /
      doc_not_found)를 그대로 route_status에 실어, answer_generation이 분기하게 한다.

    Returns:
        dict: checklist_items, route_status
    """
    doc_id = state.get("selected_doc_id")
    # 문서 미선택(자연어 진입): 질문으로 검색해 1등 문서의 doc_id를 자동 선택한다.
    # (UI에서 문서를 고른 경우엔 selected_doc_id가 있어 이 검색을 건너뛴다.)
    if not doc_id:
        query = state.get("rewritten_question") or state["question"]
        config = state.get("config", {})
        docs = retrieve(query, config)          # route_a와 동일한 검색 경로
        if docs:
            doc_id = docs[0].metadata.get("doc_id")   # 검색 1등 문서를 대상 문서로
    # 검색으로도 문서를 못 정하면 추출기 호출 없이 단락(무거운 LLM 호출 방지)
    if not doc_id:
        return {"checklist_items": [], "route_status": "no_doc_selected"}

    result = generate_checklist(doc_id)          # 도혁님 추출기(문서당 수 분 소요)
    return {
        "checklist_items": result.get("items", []),
        "route_status": result.get("status", "failed"),
    }