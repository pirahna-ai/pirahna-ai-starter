// Package main implements the Enterprise Work Management API with Gin.
//
// The business API is the policy enforcement point; Pirahna AI Access is the
// policy decision point. This starter ships a fail-closed authorization
// middleware: requests are denied by default unless AUTHZ_MODE=open is set for
// local development. Real deployments replace authorize() with a call to the
// Pirahna AI Access decision API.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// errBody is the canonical error envelope shared across frameworks.
type errBody struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func fail(c *gin.Context, status int, code, msg string) {
	c.JSON(status, gin.H{"error": errBody{Code: code, Message: msg}})
	c.Abort()
}

func notFound(c *gin.Context, msg string) {
	fail(c, http.StatusNotFound, "not_found", msg)
}

func internal(c *gin.Context, err error) {
	fail(c, http.StatusInternalServerError, "internal_error", err.Error())
}

// toolForRequest maps an HTTP request to the canonical MCP tool name defined in
// contracts/tools.json.
func toolForRequest(method, path string) string {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	segs := make([]string, 0, len(parts))
	for _, p := range parts {
		if p != "" {
			segs = append(segs, p)
		}
	}
	n := len(segs)
	switch method {
	case http.MethodGet:
		if n == 1 {
			switch segs[0] {
			case "departments":
				return "list_departments"
			case "projects":
				return "list_projects"
			case "work-items":
				return "list_work_items"
			case "approvals":
				return "list_approvals"
			}
		}
		if n == 2 {
			switch segs[0] {
			case "departments":
				return "get_department"
			case "projects":
				return "get_project"
			case "work-items":
				return "get_work_item"
			}
		}
	case http.MethodPost:
		if n == 1 {
			switch segs[0] {
			case "projects":
				return "create_project"
			case "work-items":
				return "create_work_item"
			case "approvals":
				return "submit_for_approval"
			}
		}
		if n == 3 && segs[0] == "approvals" {
			switch segs[2] {
			case "approve":
				return "approve_request"
			case "reject":
				return "reject_request"
			}
		}
	case http.MethodPatch:
		if n == 3 && segs[0] == "work-items" && segs[2] == "assignee" {
			return "assign_work_item"
		}
	}
	return ""
}

// authzDecision is the response body from Pirahna AI Access POST /authorize.
type authzDecision struct {
	Allow  bool   `json:"allow"`
	Reason string `json:"reason"`
	Role   string `json:"role"`
}

// enforce asks Pirahna AI Access (POST /authorize) for a decision. It returns
// the principal on allow, or a denial reason. Failures deny (fail-closed).
func enforce(c *gin.Context) (principal string, deniedReason string) {
	base := strings.TrimRight(os.Getenv("AUTHZ_URL"), "/")
	if base == "" {
		return "", "authorization service not configured"
	}
	tool := toolForRequest(c.Request.Method, c.Request.URL.Path)
	if tool == "" {
		return "", "no authorization mapping for this request"
	}
	principal = c.GetHeader("X-Principal")
	payload, err := json.Marshal(map[string]string{"tool": tool, "principalId": principal})
	if err != nil {
		return "", "invalid authorization request"
	}
	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, base+"/authorize", bytes.NewReader(payload))
	if err != nil {
		return "", "authorization request failed"
	}
	req.Header.Set("Content-Type", "application/json")
	if auth := c.GetHeader("Authorization"); auth != "" {
		req.Header.Set("Authorization", auth)
	}
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", "authorization service unavailable (fail-closed)"
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", "authorization service error (fail-closed)"
	}
	var d authzDecision
	if err := json.NewDecoder(resp.Body).Decode(&d); err != nil {
		return "", "invalid authorization response (fail-closed)"
	}
	if !d.Allow {
		if d.Reason == "" {
			d.Reason = "denied by policy"
		}
		return "", d.Reason
	}
	return principal, ""
}

// authorize is the fail-closed authorization middleware. AUTHZ_MODE=open
// bypasses authorization for local development; AUTHZ_MODE=enforce asks
// Pirahna AI Access for a real allow/deny decision; anything else denies.
func authorize() gin.HandlerFunc {
	return func(c *gin.Context) {
		if os.Getenv("AUTHZ_MODE") == "open" {
			c.Set("principal", c.GetHeader("X-Principal"))
			c.Next()
			return
		}
		if os.Getenv("AUTHZ_MODE") == "enforce" {
			if principal, reason := enforce(c); reason == "" {
				c.Set("principal", principal)
				c.Next()
				return
			} else {
				fail(c, http.StatusForbidden, "forbidden", reason)
				return
			}
		}
		fail(c, http.StatusForbidden, "forbidden", "authorization not configured (fail-closed)")
	}
}

// newRouter builds the router against any Store implementation.
func newRouter(s Store) *gin.Engine {
	r := gin.Default()
	r.Use(authorize())

	// ---- departments ----
	r.GET("/departments", func(c *gin.Context) {
		out, err := s.ListDepartments()
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, out)
	})
	r.GET("/departments/:id", func(c *gin.Context) {
		d, err := s.GetDepartment(c.Param("id"))
		if errors.Is(err, ErrNotFound) {
			notFound(c, "department not found")
			return
		}
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, d)
	})

	// ---- projects ----
	r.GET("/projects", func(c *gin.Context) {
		out, err := s.ListProjects()
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, out)
	})
	r.GET("/projects/:id", func(c *gin.Context) {
		p, err := s.GetProject(c.Param("id"))
		if errors.Is(err, ErrNotFound) {
			notFound(c, "project not found")
			return
		}
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, p)
	})
	r.POST("/projects", func(c *gin.Context) {
		var in struct {
			Name         string `json:"name"`
			DepartmentID string `json:"department_id"`
		}
		if err := c.ShouldBindJSON(&in); err != nil || in.Name == "" || in.DepartmentID == "" {
			fail(c, http.StatusBadRequest, "validation_error", "name and department_id are required")
			return
		}
		p, err := s.CreateProject(in.Name, in.DepartmentID)
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusCreated, p)
	})

	// ---- work items ----
	r.GET("/work-items", func(c *gin.Context) {
		out, err := s.ListWorkItems(c.Query("project_id"))
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, out)
	})
	r.GET("/work-items/:id", func(c *gin.Context) {
		w, err := s.GetWorkItem(c.Param("id"))
		if errors.Is(err, ErrNotFound) {
			notFound(c, "work item not found")
			return
		}
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, w)
	})
	r.POST("/work-items", func(c *gin.Context) {
		var in struct {
			ProjectID   string `json:"project_id"`
			Title       string `json:"title"`
			Description string `json:"description"`
		}
		if err := c.ShouldBindJSON(&in); err != nil || in.ProjectID == "" || in.Title == "" {
			fail(c, http.StatusBadRequest, "validation_error", "project_id and title are required")
			return
		}
		w, err := s.CreateWorkItem(in.ProjectID, in.Title, in.Description)
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusCreated, w)
	})
	r.PATCH("/work-items/:id/assignee", func(c *gin.Context) {
		var in struct {
			Assignee string `json:"assignee"`
		}
		if err := c.ShouldBindJSON(&in); err != nil || in.Assignee == "" {
			fail(c, http.StatusBadRequest, "validation_error", "assignee is required")
			return
		}
		w, err := s.AssignWorkItem(c.Param("id"), in.Assignee)
		if errors.Is(err, ErrNotFound) {
			notFound(c, "work item not found")
			return
		}
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, w)
	})

	// ---- approvals ----
	r.GET("/approvals", func(c *gin.Context) {
		out, err := s.ListApprovals()
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, out)
	})
	r.POST("/approvals", func(c *gin.Context) {
		var in struct {
			WorkItemID string `json:"work_item_id"`
		}
		if err := c.ShouldBindJSON(&in); err != nil || in.WorkItemID == "" {
			fail(c, http.StatusBadRequest, "validation_error", "work_item_id is required")
			return
		}
		a, err := s.CreateApproval(in.WorkItemID, c.GetString("principal"))
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusCreated, a)
	})
	r.POST("/approvals/:id/approve", decideApproval(s, "approved"))
	r.POST("/approvals/:id/reject", decideApproval(s, "rejected"))

	return r
}

func decideApproval(s Store, status string) gin.HandlerFunc {
	return func(c *gin.Context) {
		a, err := s.DecideApproval(c.Param("id"), status)
		if errors.Is(err, ErrNotFound) {
			notFound(c, "approval not found")
			return
		}
		if err != nil {
			internal(c, err)
			return
		}
		c.JSON(http.StatusOK, a)
	}
}

func main() {
	var store Store
	if uri := os.Getenv("MONGO_URI"); uri != "" {
		dbName := os.Getenv("MONGO_DB")
		if dbName == "" {
			dbName = "workflow"
		}
		ms, err := newMongoStore(uri, dbName)
		if err != nil {
			log.Fatalf("mongodb: %v", err)
		}
		store = ms
		log.Printf("using MongoDB (db=%s)", dbName)
	} else {
		store = newMemoryStore()
		log.Printf("using in-memory store (set MONGO_URI for MongoDB)")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	log.Printf("work-management (go-gin) listening on :%s", port)
	if err := newRouter(store).Run(":" + port); err != nil {
		log.Fatal(err)
	}
}
