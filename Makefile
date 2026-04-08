# InsForge Management Makefile

# Colors
BLUE=\033[0;34m
GREEN=\033[0;32m
RED=\033[0;31m
YELLOW=\033[0;33m
NC=\033[0m # No Color

.PHONY: up down restart install clean help

# Mặc định khi chạy 'make' không tham số sẽ hiển thị hướng dẫn
help:
	@echo -e "$(BLUE)Các lệnh có sẵn:$(NC)"
	@echo -e "  $(GREEN)make up$(NC)      - Khởi động toàn bộ dịch vụ (Docker + Frontend/Backend)"
	@echo -e "  $(GREEN)make down$(NC)    - Dừng và gỡ bỏ các container Docker"
	@echo -e "  $(GREEN)make restart$(NC) - Khởi động lại toàn bộ hệ thống"
	@echo -e "  $(GREEN)make install$(NC) - Cài đặt tất cả thư viện (dependencies)"
	@echo -e "  $(GREEN)make clean$(NC)   - Dọn dẹp dữ liệu rác và node_modules"

# Lệnh khởi tạo và chạy
up:
	@echo -e "$(BLUE)>>> Đang chuẩn bị môi trường...$(NC)"
	@if [ ! -f .env ]; then \
		echo -e "$(YELLOW)Chưa thấy file .env, đang tạo từ .env.example...$(NC)"; \
		cp .env.example .env || { echo -e "$(RED)Lỗi: Không thể copy .env$(NC)"; exit 1; }; \
	fi
	
	@echo -e "$(BLUE)>>> Đang khởi động Infrastructure (Postgres & PostgREST)...$(NC)"
	@docker compose up -d postgres postgrest || { echo -e "$(RED)Lỗi: Docker compose thất bại! Hãy kiểm tra Docker Desktop.$(NC)"; exit 1; }
	
	@if [ ! -d node_modules ]; then \
		echo -e "$(BLUE)>>> Đang cài đặt thư viện (lần đầu)...$(NC)" ; \
		npm run install:all || { echo -e "$(RED)Lỗi: Cài đặt thư viện thất bại!$(NC)"; exit 1; }; \
	fi
	
	@echo -e "\n$(GREEN)✅ TẤT CẢ ĐÃ HOÀN TẤT!$(NC)"
	@echo -e "$(YELLOW)-------------------------------------------------------$(NC)"
	@echo -e "🚀 Dự án đang chạy tại:"
	@echo -e "🔗 Dashboard: $(GREEN)http://localhost:7131$(NC)"
	@echo -e "🔗 API Backend: $(GREEN)http://localhost:7130$(NC)"
	@echo -e "$(YELLOW)-------------------------------------------------------$(NC)"
	@echo -e "$(BLUE)>>> Đang khởi động Dashboard... (Nhấn Ctrl+C để dừng)$(NC)\n"
	@npm run dev

# Lệnh dừng
down:
	@echo -e "$(YELLOW)>>> Đang dừng các dịch vụ Docker...$(NC)"
	@docker compose down

# Lệnh khởi động lại
restart:
	@echo -e "$(BLUE)>>> Đang khởi động lại toàn bộ hệ thống...$(NC)"
	@$(MAKE) down
	@$(MAKE) up

# Lệnh cài đặt thủ công
install:
	@echo -e "$(BLUE)>>> Đang cài đặt tất cả dependencies...$(NC)"
	@npm run install:all

# Lệnh dọn dẹp
clean:
	@echo -e "$(RED)>>> Đang dọn dẹp dữ liệu và thư viện...$(NC)"
	@docker compose down -v
	@rm -rf node_modules backend/node_modules frontend/node_modules
	@echo -e "$(GREEN)Dọn dẹp hoàn tất!$(NC)"
