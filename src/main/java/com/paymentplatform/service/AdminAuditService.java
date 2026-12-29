package com.paymentplatform.service;

import com.paymentplatform.dto.AdminAuditLogResponse;
import com.paymentplatform.dto.PagedResponse;
import com.paymentplatform.entity.AdminAuditLog;
import com.paymentplatform.repository.AdminAuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminAuditService {

    private static final int MAX_PAGE_SIZE = 50;

    private final AdminAuditLogRepository auditLogRepository;

    public AdminAuditService(AdminAuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional
    public void record(String adminEmail, String action, String targetResource, String result, String details) {
        AdminAuditLog log = new AdminAuditLog();
        log.setAdminEmail(adminEmail);
        log.setAction(action);
        log.setTargetResource(targetResource);
        log.setResult(result);
        log.setDetails(details.length() > 500 ? details.substring(0, 500) : details);
        auditLogRepository.save(log);
    }

    @Transactional(readOnly = true)
    public PagedResponse<AdminAuditLogResponse> list(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Page<AdminAuditLog> p = auditLogRepository.findAllByOrderByCreatedAtDescIdDesc(
                PageRequest.of(safePage, safeSize));
        return new PagedResponse<>(
                p.getContent().stream().map(a -> new AdminAuditLogResponse(
                        a.getId(), a.getAdminEmail(), a.getAction(), a.getTargetResource(),
                        a.getResult(), a.getDetails(), a.getCreatedAt())).toList(),
                p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages(), p.isLast());
    }
}
