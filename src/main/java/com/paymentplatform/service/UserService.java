package com.paymentplatform.service;

import com.paymentplatform.dto.CreateUserRequest;
import com.paymentplatform.dto.UserResponse;
import com.paymentplatform.entity.User;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional
    public UserResponse createUser(CreateUserRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new DuplicateResourceException("A user with email '" + normalizedEmail + "' already exists");
        }

        User user = new User();
        user.setFullName(request.fullName().trim());
        user.setEmail(normalizedEmail);
        User saved = userRepository.save(user);

        return new UserResponse(
                saved.getId(),
                saved.getFullName(),
                saved.getEmail(),
                saved.getStatus(),
                saved.getRole(),
                saved.getCreatedAt()
        );
    }
}
