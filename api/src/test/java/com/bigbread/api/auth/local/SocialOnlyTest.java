package com.bigbread.api.auth.local;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/** 소셜 로그인만 쓰는 모드(AUTH_SIGNUP_MODE=social): 아이디·비밀번호 가입과 로그인이 모두 꺼진다. */
@SpringBootTest(properties = {"bigbread.auth.signup-mode=social", "bigbread.kakao.rest-api-key="})
@AutoConfigureMockMvc
@Transactional
class SocialOnlyTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AuthRateLimits limits;

    private Cookie xsrf;

    @BeforeEach
    void setUp() throws Exception {
        limits.reset();
        xsrf = mvc.perform(get("/api/me")).andReturn().getResponse().getCookie("XSRF-TOKEN");
    }

    @Test
    void 화면에는_아이디_로그인과_가입과_찾기가_모두_꺼졌다고_알려_준다() throws Exception {
        mvc.perform(get("/api/auth/options")).andExpect(status().isOk())
                .andExpect(jsonPath("$.localLogin").value(false))
                .andExpect(jsonPath("$.signupEnabled").value(false))
                .andExpect(jsonPath("$.collectEmail").value(false))
                .andExpect(jsonPath("$.recoveryEnabled").value(false))
                .andExpect(jsonPath("$.verifyIdentity").value(false));
    }

    @Test
    void 아이디_로그인과_가입은_거부하고_계정을_만들지_않는다() throws Exception {
        mvc.perform(withCsrf(post("/api/auth/login")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"loginId\":\"anyone1\",\"password\":\"BreadLover7!x\"}")).andExpect(status().isNotFound());
        mvc.perform(withCsrf(post("/api/auth/signup")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"loginId\":\"anyone1\",\"password\":\"BreadLover7!x\",\"nickname\":\"손님\",\"agreedToTerms\":true}"))
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM local_credential WHERE login_id = 'anyone1'", Long.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pending_signup", Long.class)).isZero();
    }

    private MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder) {
        return builder.cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue());
    }
}
