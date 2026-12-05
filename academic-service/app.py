"""Academic Service (Port 5001) - Dịch vụ Quản lý Đào tạo & Hồ sơ Sinh viên."""

import json
import re
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

DATA_FILE = Path(__file__).resolve().parent / "data" / "students.json"
STUDENT_ID_PATTERN = re.compile(r"^SV\d{3}$")


class APIError(Exception):
    """Ngoại lệ chuẩn hóa trả về đúng cấu trúc JSON của hệ thống."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        self.status_code = status_code
        self.code = code
        self.message = message


def load_students() -> dict[str, dict]:
    """Đọc danh sách sinh viên từ CSDL giả lập academic_db (students.json)."""
    if not DATA_FILE.exists():
        return {}
    with DATA_FILE.open("r", encoding="utf-8") as file:
        records = json.load(file)
    return {item["student_id"]: item for item in records}


app = FastAPI(
    title="Academic Service API",
    description="Hệ thống Đào tạo (Port 5001) - Quản lý hồ sơ, ngành học, lớp và điểm số sinh viên.",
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
def health_check() -> dict:
    """Kiểm tra trạng thái hoạt động của Academic Service."""
    students = load_students()
    return {
        "success": True,
        "service": "academic-service",
        "status": "UP",
        "port": 5001,
        "total_students": len(students),
    }


@app.get("/api/v1/students", tags=["Students"])
def list_students(q: Optional[str] = Query(default=None, description="Từ khóa tìm kiếm theo MSSV hoặc họ tên")) -> dict:
    """Lấy danh sách tất cả sinh viên (hỗ trợ lọc gợi ý tìm kiếm)."""
    students = list(load_students().values())
    if q:
        keyword = q.strip().lower()
        students = [
            sv for sv in students
            if keyword in sv["student_id"].lower() or keyword in sv["full_name"].lower()
        ]
    return {
        "success": True,
        "total": len(students),
        "data": students,
    }


@app.get("/api/v1/students/{student_id}", tags=["Students"])
def get_student(student_id: str) -> dict:
    """Lấy thông tin chi tiết của 1 sinh viên theo mã MSSV."""
    if not STUDENT_ID_PATTERN.match(student_id):
        raise APIError(
            status_code=400,
            code="INVALID_STUDENT_ID_FORMAT",
            message="Mã sinh viên không đúng định dạng chuẩn (Phải bắt đầu bằng 'SV' theo sau là 3 chữ số, ví dụ: SV001).",
        )

    students = load_students()
    student = students.get(student_id)
    if not student:
        raise APIError(
            status_code=404,
            code="STUDENT_NOT_FOUND",
            message=f"Không tìm thấy sinh viên có mã '{student_id}' trong hệ thống Đào tạo.",
        )

    return {
        "success": True,
        "data": student,
    }


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=5001)
