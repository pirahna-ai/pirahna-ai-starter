package main

// Store abstracts the persistence layer so the same handlers run against the
// in-memory store or MongoDB.
type Store interface {
	ListDepartments() ([]Department, error)
	GetDepartment(id string) (*Department, error)

	ListProjects() ([]Project, error)
	GetProject(id string) (*Project, error)
	CreateProject(name, departmentID string) (Project, error)

	ListWorkItems(projectID string) ([]WorkItem, error)
	GetWorkItem(id string) (*WorkItem, error)
	CreateWorkItem(projectID, title, description string) (WorkItem, error)
	AssignWorkItem(id, assignee string) (*WorkItem, error)

	ListApprovals() ([]Approval, error)
	CreateApproval(workItemID, requestedBy string) (Approval, error)
	DecideApproval(id, status string) (*Approval, error)
}
