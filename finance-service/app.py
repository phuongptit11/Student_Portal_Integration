"""Finance Service (Port 5002) - Dịch vụ Quản lý Tài chính & Học phí."""

from datetime import datetime
import json
from pathlib import Path
import re
from typing import Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
import uvicorn

DATA_FILE = Path(__file__).resolve().parent / "data" / "tuitions.json"
STUDENT_ID_PATTERN = re.compile(r"^SV\d{3}$")

# Trạng thái giả lập sự cố (Chaos Mode) để kiểm thử HTTP 503 Service Unavailable
chaos_state = {"enabled": False}


class APIError(Exception):
    """Ngoại lệ chuẩn hóa trả về đúng cấu trúc JSON của hệ thống."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        self.status_code = status_code
        self.code = code
        self.message = message


class PaymentRequest(BaseModel):
    amount: int = Field(..., description="Số tiền thanh toán (VNĐ)")
    method: str = Field(default="Cổng thanh toán Portal", description="Phương thức thanh toán")
    note: str = Field(default="Đóng học phí trực tuyến", description="Ghi chú giao dịch")


class ChaosToggleRequest(BaseModel):
    enabled: Optional[bool] = Field(default=None, description="Bật/tắt chế độ giả lập lỗi 503")


def load_tuitions() -> dict[str, dict]:
    """Đọc dữ liệu công nợ học phí từ finance_db (tuitions.json)."""
    if not DATA_FILE.exists():
        return {}
    with DATA_FILE.open("r", encoding="utf-8") as file:
        records = json.load(file)
    return {item["student_id"]: item for item in records}


def save_tuitions(records_map: dict[str, dict]) -> None:
    """Lưu cập nhật công nợ học phí vào tuitions.json."""
    with DATA_FILE.open("w", encoding="utf-8") as file:
        json.dump(list(records_map.values()), file, ensure_ascii=False, indent=2)


def ensure_service_available() -> None:
    """Kiểm tra Chaos Mode; nếu đang bật thì trả lỗi 503 Service Unavailable."""
    if chaos_state["enabled"]:
        raise APIError(
            status_code=503,
            code="FINANCE_SERVICE_UNAVAILABLE",
            message="Hệ thống Tài chính đang bảo trì hoặc quá tải (Chaos Mode 503). Vui lòng thử lại sau.",
        )


def validate_student_id(student_id: str) -> None:
    if not STUDENT_ID_PATTERN.match(student_id):
        raise APIError(
            status_code=400,
            code="INVALID_STUDENT_ID_FORMAT",
            message="Mã sinh viên không đúng định dạng chuẩn (Phải bắt đầu bằng 'SV' theo sau là 3 chữ số, ví dụ: SV001).",
        )


app = FastAPI(
    title="Finance Service API",
    description="Hệ thống Tài chính (Port 5002) - Tra cứu công nợ, học bổng và thanh toán học phí.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(APIError)
async def api_error_handler(_request: Request, exc: APIError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "error": {
                "code": exc.code,
                "message": exc.message,
            },
        },
    )


@app.get("/health", tags=["System"])
def health_check() -> JSONResponse:
    """Kiểm tra trạng thái hoạt động của Finance Service."""
    if chaos_state["enabled"]:
        return JSONResponse(
            status_code=503,
            content={
                "success": False,
                "service": "finance-service",
                "status": "DOWN (CHAOS_MODE)",
                "port": 5002,
            },
        )
    return JSONResponse(
        status_code=200,
        content={
            "success": True,
            "service": "finance-service",
            "status": "UP",
            "port": 5002,
        },
    )


@app.get("/api/v1/chaos/status", tags=["Chaos Testing"])
def get_chaos_status() -> dict:
    """Xem trạng thái giả lập sự cố 503."""
    return {
        "success": True,
        "data": {"chaos_enabled": chaos_state["enabled"]},
    }


@app.post("/api/v1/chaos/toggle", tags=["Chaos Testing"])
def toggle_chaos(payload: Optional[ChaosToggleRequest] = None) -> dict:
    """Bật/tắt chế độ giả lập sự cố 503 để kiểm thử Graceful Degradation."""
    if payload is not None and payload.enabled is not None:
        chaos_state["enabled"] = payload.enabled
    else:
        chaos_state["enabled"] = not chaos_state["enabled"]

    status_text = "ĐÃ BẬT (Trả lỗi 503)" if chaos_state["enabled"] else "ĐÃ TẮT (Hoạt động bình thường)"
    return {
        "success": True,
        "message": f"Chế độ giả lập sự cố Finance Service: {status_text}",
        "data": {"chaos_enabled": chaos_state["enabled"]},
    }


@app.get("/api/v1/tuitions", tags=["Tuitions"])
def list_tuitions() -> dict:
    """Lấy danh sách học phí của toàn bộ sinh viên (phục vụ phân hệ Quản trị / Tài chính)."""
    ensure_service_available()
    tuitions = list(load_tuitions().values())
    return {
        "success": True,
        "total": len(tuitions),
        "data": tuitions,
    }


@app.get("/api/v1/tuitions/{student_id}", tags=["Tuitions"])
def get_tuition(student_id: str) -> dict:
    """Tra cứu công nợ, số tín chỉ và lịch sử học phí của sinh viên."""
    ensure_service_available()
    validate_student_id(student_id)

    tuitions = load_tuitions()
    record = tuitions.get(student_id)
    if not record:
        raise APIError(
            status_code=404,
            code="TUITION_NOT_FOUND",
            message=f"Không tìm thấy thông tin học phí của sinh viên '{student_id}'.",
        )

    return {
        "success": True,
        "data": record,
    }


@app.post("/api/v1/tuitions/{student_id}/pay", tags=["Tuitions"])
def pay_tuition(student_id: str, payload: PaymentRequest) -> dict:
    """Cập nhật đóng học phí cho sinh viên (minh họa thay đổi trạng thái công nợ)."""
    ensure_service_available()
    validate_student_id(student_id)

    if payload.amount <= 0:
        raise APIError(
            status_code=400,
            code="INVALID_PAYMENT_AMOUNT",
            message="Số tiền thanh toán phải lớn hơn 0 VNĐ.",
        )

    tuitions = load_tuitions()
    record = tuitions.get(student_id)
    if not record:
        raise APIError(
            status_code=404,
            code="TUITION_NOT_FOUND",
            message=f"Không tìm thấy hồ sơ học phí của sinh viên '{student_id}'.",
        )

    if record["debt"] <= 0:
        raise APIError(
            status_code=400,
            code="TUITION_ALREADY_PAID",
            message="Sinh viên đã hoàn thành học phí hoặc không có công nợ cần thanh toán.",
        )

    if payload.amount > record["debt"]:
        raise APIError(
            status_code=400,
            code="PAYMENT_EXCEEDS_DEBT",
            message=f"Số tiền thanh toán ({payload.amount:,}đ) vượt quá công nợ hiện tại ({record['debt']:,}đ).",
        )

    record["paid"] += payload.amount
    record["debt"] = max(0, record["debt"] - payload.amount)
    if record["debt"] == 0:
        record["status"] = "ĐÃ HOÀN THÀNH"

    txn_id = f"TXN-{datetime.now().strftime('%Y%m%d%H%M%S')}"
    record.setdefault("payment_history", []).append(
        {
            "transaction_id": txn_id,
            "date": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "amount": payload.amount,
            "method": payload.method,
            "note": payload.note,
        }
    )

    tuitions[student_id] = record
    save_tuitions(tuitions)

    return {
        "success": True,
        "message": "Thanh toán học phí thành công.",
        "data": record,
    }


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=5002)
