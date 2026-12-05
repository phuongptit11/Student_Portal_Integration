"""Student Portal BFF & Web UI (Port 5000) - Cổng thông tin tổng hợp dữ liệu qua REST API."""

import asyncio
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import time
from typing import Any, Optional

from fastapi import FastAPI, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import httpx
from pydantic import BaseModel, Field
import uvicorn

BASE_DIR = Path(__file__).resolve().parent
USERS_FILE = BASE_DIR / "data" / "users.json"
ACADEMIC_BASE_URL = os.getenv("ACADEMIC_SERVICE_URL", "http://localhost:5001")
FINANCE_BASE_URL = os.getenv("FINANCE_SERVICE_URL", "http://localhost:5002")
REQUEST_TIMEOUT = 2.5
VALID_ROLES = {"STUDENT", "FINANCE_STAFF", "ACADEMIC_ADMIN"}
STUDENT_ID_PATTERN = re.compile(r"^SV\d{3}$")

# Phiên đăng nhập lưu trên Portal Gateway
SESSIONS: dict[str, dict[str, Any]] = {}

app = FastAPI(
    title="Student Portal Gateway (BFF)",
    description="Cổng thông tin Sinh viên & Quản trị (Port 5000) - Tổng hợp dữ liệu từ Academic (5001) & Finance (5002) qua REST API.",
    version="2.0.0",
)

app.mount("/static", StaticFiles(directory=str(BASE_DIR / "static")), name="static")
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))


class LoginPayload(BaseModel):
    username: str = Field(..., min_length=2)
    password: str = Field(..., min_length=4)


class RegisterPayload(BaseModel):
    username: str = Field(..., min_length=3, max_length=30)
    password: str = Field(..., min_length=6)
    full_name: str = Field(..., min_length=2)
    role: str = Field(default="STUDENT")
    student_id: Optional[str] = Field(default=None)
    department: Optional[str] = Field(default=None)


class PortalPaymentPayload(BaseModel):
    amount: int
    method: str = "Chuyển khoản VietQR"
    note: str = "Đóng học phí qua Cổng thông tin"


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def load_users() -> list[dict[str, Any]]:
    if not USERS_FILE.exists():
        return []
    with USERS_FILE.open("r", encoding="utf-8") as file:
        return json.load(file)


def save_users(users: list[dict[str, Any]]) -> None:
    USERS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with USERS_FILE.open("w", encoding="utf-8") as file:
        json.dump(users, file, ensure_ascii=False, indent=2)


def sanitize_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
        "student_id": user.get("student_id"),
        "department": user.get("department"),
    }


def get_current_user(request: Request) -> Optional[dict[str, Any]]:
    token = request.cookies.get("portal_session")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
    if not token:
        return None
    return SESSIONS.get(token)


async def call_service_get(client: httpx.AsyncClient, service_name: str, url: str) -> dict[str, Any]:
    """Gọi REST API GET tới một dịch vụ độc lập và xử lý chịu lỗi (Graceful Degradation)."""
    started = time.perf_counter()
    try:
        resp = await client.get(url, timeout=REQUEST_TIMEOUT)
        latency_ms = round((time.perf_counter() - started) * 1000, 1)
        try:
            body = resp.json()
        except ValueError:
            body = {"success": False, "error": {"code": "INVALID_JSON", "message": resp.text}}

        if resp.status_code == 200 and body.get("success"):
            return {
                "service": service_name,
                "available": True,
                "status_code": 200,
                "latency_ms": latency_ms,
                "data": body.get("data"),
                "error": None,
            }

        error_obj = body.get("error") or {
            "code": f"HTTP_{resp.status_code}",
            "message": body.get("detail", "Lỗi không xác định từ dịch vụ."),
        }
        return {
            "service": service_name,
            "available": resp.status_code < 500,
            "status_code": resp.status_code,
            "latency_ms": latency_ms,
            "data": None,
            "error": error_obj,
        }
    except (httpx.ConnectError, httpx.TimeoutException, httpx.HTTPError):
        latency_ms = round((time.perf_counter() - started) * 1000, 1)
        return {
            "service": service_name,
            "available": False,
            "status_code": 503,
            "latency_ms": latency_ms,
            "data": None,
            "error": {
                "code": "SERVICE_UNAVAILABLE",
                "message": "Hệ thống Cổng thanh toán đang bảo trì định kỳ. Dữ liệu đào tạo vẫn hoạt động bình thường.",
            },
        }


# -----------------------------------------------------------------------------
# WEB UI
# -----------------------------------------------------------------------------
@app.get("/", response_class=HTMLResponse, tags=["Web UI"])
async def index(request: Request) -> HTMLResponse:
    """Trang chủ Cổng thông tin Sinh viên & Quản trị."""
    return templates.TemplateResponse(request=request, name="index.html")


# -----------------------------------------------------------------------------
# AUTHENTICATION (3 PHÂN QUYỀN: STUDENT, FINANCE_STAFF, ACADEMIC_ADMIN)
# -----------------------------------------------------------------------------
@app.post("/api/auth/login", tags=["Auth"])
async def login(payload: LoginPayload, response: Response) -> JSONResponse:
    username = payload.username.strip().lower()
    users = load_users()
    matched = next((u for u in users if u["username"].lower() == username), None)

    if not matched or matched["password_hash"] != hash_password(payload.password):
        return JSONResponse(
            status_code=401,
            content={
                "success": False,
                "error": {
                    "code": "INVALID_CREDENTIALS",
                    "message": "Tên đăng nhập hoặc mật khẩu không chính xác.",
                },
            },
        )

    token = secrets.token_urlsafe(24)
    user_info = sanitize_user(matched)
    SESSIONS[token] = user_info
    response = JSONResponse(status_code=200, content={"success": True, "data": user_info, "token": token})
    response.set_cookie(key="portal_session", value=token, httponly=True, samesite="lax", max_age=86400)
    return response


@app.post("/api/auth/register", tags=["Auth"])
async def register(payload: RegisterPayload) -> JSONResponse:
    username = payload.username.strip().lower()
    role = payload.role.strip().upper()

    if role not in VALID_ROLES:
        return JSONResponse(
            status_code=400,
            content={"success": False, "error": {"code": "INVALID_ROLE", "message": "Phân quyền không hợp lệ."}},
        )

    users = load_users()
    if any(u["username"].lower() == username for u in users):
        return JSONResponse(
            status_code=400,
            content={"success": False, "error": {"code": "USERNAME_EXISTS", "message": "Tên đăng nhập đã tồn tại."}},
        )

    student_id = None
    if role == "STUDENT":
        raw_sid = (payload.student_id or "").strip().upper()
        if not STUDENT_ID_PATTERN.match(raw_sid):
            return JSONResponse(
                status_code=400,
                content={
                    "success": False,
                    "error": {
                        "code": "INVALID_STUDENT_ID_FORMAT",
                        "message": "Tài khoản Sinh viên cần nhập MSSV hợp lệ (ví dụ: SV001 đến SV015).",
                    },
                },
            )
        student_id = raw_sid

    department = payload.department or (
        "Phòng Tài chính - Kế toán"
        if role == "FINANCE_STAFF"
        else ("Phòng Quản lý Đào tạo" if role == "ACADEMIC_ADMIN" else "Sinh viên Chính quy")
    )

    new_user = {
        "username": username,
        "password_hash": hash_password(payload.password),
        "full_name": payload.full_name.strip(),
        "role": role,
        "student_id": student_id,
        "department": department,
    }
    users.append(new_user)
    save_users(users)

    token = secrets.token_urlsafe(24)
    user_info = sanitize_user(new_user)
    SESSIONS[token] = user_info
    response = JSONResponse(status_code=201, content={"success": True, "data": user_info, "token": token})
    response.set_cookie(key="portal_session", value=token, httponly=True, samesite="lax", max_age=86400)
    return response


@app.post("/api/auth/logout", tags=["Auth"])
async def logout(request: Request) -> JSONResponse:
    token = request.cookies.get("portal_session")
    if token and token in SESSIONS:
        SESSIONS.pop(token, None)
    response = JSONResponse(status_code=200, content={"success": True, "message": "Đã đăng xuất."})
    response.delete_cookie("portal_session")
    return response


@app.get("/api/auth/me", tags=["Auth"])
async def get_me(request: Request) -> JSONResponse:
    user = get_current_user(request)
    if not user:
        return JSONResponse(
            status_code=401,
            content={"success": False, "error": {"code": "UNAUTHORIZED", "message": "Chưa đăng nhập."}},
        )
    return JSONResponse(status_code=200, content={"success": True, "data": user})


# -----------------------------------------------------------------------------
# PORTAL BFF AGGREGATION ENDPOINTS
# -----------------------------------------------------------------------------
@app.get("/api/portal/students", tags=["Portal BFF"])
async def portal_list_students() -> JSONResponse:
    """Lấy danh sách sinh viên từ Academic Service (5001) để gợi ý tìm kiếm."""
    async with httpx.AsyncClient() as client:
        result = await call_service_get(client, "Academic Service", f"{ACADEMIC_BASE_URL}/api/v1/students")
    if result["status_code"] == 200:
        return JSONResponse(status_code=200, content={"success": True, "data": result["data"]})
    return JSONResponse(
        status_code=result["status_code"],
        content={"success": False, "error": result["error"]},
    )


@app.get("/api/portal/dashboard/{student_id}", tags=["Portal BFF"])
async def get_student_dashboard(student_id: str) -> dict[str, Any]:
    """
    Endpoint tổng hợp (Aggregation):
    Gọi đồng thời Academic API (5001) và Finance API (5002).
    Áp dụng Graceful Degradation nếu một dịch vụ bị gián đoạn.
    """
    academic_url = f"{ACADEMIC_BASE_URL}/api/v1/students/{student_id}"
    finance_url = f"{FINANCE_BASE_URL}/api/v1/tuitions/{student_id}"

    async with httpx.AsyncClient() as client:
        academic_res, finance_res = await asyncio.gather(
            call_service_get(client, "Academic Service", academic_url),
            call_service_get(client, "Finance Service", finance_url),
        )

    return {
        "success": True,
        "student_id": student_id,
        "aggregated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "academic": academic_res,
        "finance": finance_res,
    }


@app.get("/api/portal/management/overview", tags=["Portal BFF"])
async def get_management_overview() -> dict[str, Any]:
    """
    Tổng hợp dữ liệu toàn trường cho Cán bộ Tài chính & Quản trị Đào tạo:
    Gọi song song danh sách sinh viên (5001) và danh sách học phí (5002).
    """
    async with httpx.AsyncClient() as client:
        academic_res, finance_res = await asyncio.gather(
            call_service_get(client, "Academic Service", f"{ACADEMIC_BASE_URL}/api/v1/students"),
            call_service_get(client, "Finance Service", f"{FINANCE_BASE_URL}/api/v1/tuitions"),
        )

    students = academic_res["data"] or []
    tuitions_list = finance_res["data"] or []
    tuitions_map = {t["student_id"]: t for t in tuitions_list}

    merged = []
    for sv in students:
        merged.append({
            "academic": sv,
            "finance": tuitions_map.get(sv["student_id"]),
        })

    return {
        "success": True,
        "academic_available": academic_res["status_code"] == 200,
        "finance_available": finance_res["status_code"] == 200,
        "data": merged,
    }


@app.post("/api/portal/tuitions/{student_id}/pay", tags=["Portal BFF"])
async def portal_pay_tuition(student_id: str, payload: PortalPaymentPayload) -> JSONResponse:
    """Chuyển tiếp yêu cầu thanh toán học phí tới Finance Service (5002)."""
    url = f"{FINANCE_BASE_URL}/api/v1/tuitions/{student_id}/pay"
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(url, json=payload.model_dump(), timeout=REQUEST_TIMEOUT)
        return JSONResponse(status_code=resp.status_code, content=resp.json())
    except (httpx.ConnectError, httpx.TimeoutException, httpx.HTTPError):
        return JSONResponse(
            status_code=503,
            content={
                "success": False,
                "error": {
                    "code": "FINANCE_SERVICE_UNAVAILABLE",
                    "message": "Không thể thực hiện thanh toán vì Hệ thống Cổng thanh toán đang bảo trì.",
                },
            },
        )


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=5000)
