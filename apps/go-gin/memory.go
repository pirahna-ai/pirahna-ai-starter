package main

import (
	"fmt"
	"sort"
	"sync"
	"time"
)

// memoryStore is the in-memory implementation used when MONGO_URI is unset.
type memoryStore struct {
	mu          sync.Mutex
	seq         int
	departments map[string]Department
	projects    map[string]Project
	workItems   map[string]WorkItem
	approvals   map[string]Approval
}

func newMemoryStore() *memoryStore {
	return &memoryStore{
		seq: 1000,
		departments: map[string]Department{
			"dep-eng": {ID: "dep-eng", Name: "Engineering"},
			"dep-ops": {ID: "dep-ops", Name: "Operations"},
		},
		projects: map[string]Project{
			"proj-1": {ID: "proj-1", Name: "Security Review", DepartmentID: "dep-eng", CreatedAt: "2026-01-05T09:00:00Z"},
			"proj-2": {ID: "proj-2", Name: "Data Platform", DepartmentID: "dep-eng", CreatedAt: "2026-01-12T09:00:00Z"},
		},
		workItems: map[string]WorkItem{
			"wi-1": {ID: "wi-1", ProjectID: "proj-1", Title: "Review access controls", Status: "open", CreatedAt: "2026-01-06T09:00:00Z"},
			"wi-2": {ID: "wi-2", ProjectID: "proj-1", Title: "Add MCP endpoint", Assignee: "ana", Status: "in-progress", CreatedAt: "2026-01-06T10:00:00Z"},
			"wi-3": {ID: "wi-3", ProjectID: "proj-2", Title: "Backfill snapshots", Status: "open", CreatedAt: "2026-01-13T09:00:00Z"},
		},
		approvals: map[string]Approval{
			"ap-1": {ID: "ap-1", WorkItemID: "wi-2", RequestedBy: "ana", Status: "pending"},
		},
	}
}

func (s *memoryStore) nextID(prefix string) string {
	s.seq++
	return fmt.Sprintf("%s-%d", prefix, s.seq)
}

func now() string { return time.Now().UTC().Format(time.RFC3339) }

func (s *memoryStore) ListDepartments() ([]Department, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	keys := make([]string, 0, len(s.departments))
	for k := range s.departments {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	out := make([]Department, 0, len(keys))
	for _, k := range keys {
		out = append(out, s.departments[k])
	}
	return out, nil
}

func (s *memoryStore) GetDepartment(id string) (*Department, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if d, ok := s.departments[id]; ok {
		return &d, nil
	}
	return nil, ErrNotFound
}

func (s *memoryStore) ListProjects() ([]Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	keys := make([]string, 0, len(s.projects))
	for k := range s.projects {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	out := make([]Project, 0, len(keys))
	for _, k := range keys {
		out = append(out, s.projects[k])
	}
	return out, nil
}

func (s *memoryStore) GetProject(id string) (*Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p, ok := s.projects[id]; ok {
		return &p, nil
	}
	return nil, ErrNotFound
}

func (s *memoryStore) CreateProject(name, departmentID string) (Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p := Project{ID: s.nextID("proj"), Name: name, DepartmentID: departmentID, CreatedAt: now()}
	s.projects[p.ID] = p
	return p, nil
}

func (s *memoryStore) ListWorkItems(projectID string) ([]WorkItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	keys := make([]string, 0, len(s.workItems))
	for k := range s.workItems {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	out := make([]WorkItem, 0, len(keys))
	for _, k := range keys {
		w := s.workItems[k]
		if projectID != "" && w.ProjectID != projectID {
			continue
		}
		out = append(out, w)
	}
	return out, nil
}

func (s *memoryStore) GetWorkItem(id string) (*WorkItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if w, ok := s.workItems[id]; ok {
		return &w, nil
	}
	return nil, ErrNotFound
}

func (s *memoryStore) CreateWorkItem(projectID, title, description string) (WorkItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	w := WorkItem{ID: s.nextID("wi"), ProjectID: projectID, Title: title, Description: description, Status: "open", CreatedAt: now()}
	s.workItems[w.ID] = w
	return w, nil
}

func (s *memoryStore) AssignWorkItem(id, assignee string) (*WorkItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	w, ok := s.workItems[id]
	if !ok {
		return nil, ErrNotFound
	}
	w.Assignee = assignee
	s.workItems[id] = w
	return &w, nil
}

func (s *memoryStore) ListApprovals() ([]Approval, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	keys := make([]string, 0, len(s.approvals))
	for k := range s.approvals {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	out := make([]Approval, 0, len(keys))
	for _, k := range keys {
		out = append(out, s.approvals[k])
	}
	return out, nil
}

func (s *memoryStore) CreateApproval(workItemID, requestedBy string) (Approval, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := Approval{ID: s.nextID("ap"), WorkItemID: workItemID, RequestedBy: requestedBy, Status: "pending"}
	s.approvals[a.ID] = a
	return a, nil
}

func (s *memoryStore) DecideApproval(id, status string) (*Approval, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	a, ok := s.approvals[id]
	if !ok {
		return nil, ErrNotFound
	}
	a.Status = status
	a.DecidedAt = now()
	s.approvals[id] = a
	return &a, nil
}
