package main

import "errors"

// ErrNotFound is returned by the store when a resource does not exist.
var ErrNotFound = errors.New("not found")

// Department is a canonical contract model (see contracts/openapi.yaml).
type Department struct {
	ID     string `json:"id" bson:"_id"`
	Name   string `json:"name" bson:"name"`
	Source string `json:"-" bson:"source,omitempty"`
}

// Project is a canonical contract model.
type Project struct {
	ID           string `json:"id" bson:"_id"`
	Name         string `json:"name" bson:"name"`
	DepartmentID string `json:"department_id" bson:"department_id"`
	CreatedAt    string `json:"created_at" bson:"created_at"`
	Source       string `json:"-" bson:"source,omitempty"`
}

// WorkItem is a canonical contract model.
type WorkItem struct {
	ID          string `json:"id" bson:"_id"`
	ProjectID   string `json:"project_id" bson:"project_id"`
	Title       string `json:"title" bson:"title"`
	Description string `json:"description,omitempty" bson:"description,omitempty"`
	Assignee    string `json:"assignee,omitempty" bson:"assignee,omitempty"`
	Status      string `json:"status" bson:"status"`
	CreatedAt   string `json:"created_at" bson:"created_at"`
	Source      string `json:"-" bson:"source,omitempty"`
}

// Approval is a canonical contract model.
type Approval struct {
	ID          string `json:"id" bson:"_id"`
	WorkItemID  string `json:"work_item_id" bson:"work_item_id"`
	RequestedBy string `json:"requested_by,omitempty" bson:"requested_by,omitempty"`
	Status      string `json:"status" bson:"status"`
	DecidedAt   string `json:"decided_at,omitempty" bson:"decided_at,omitempty"`
	Source      string `json:"-" bson:"source,omitempty"`
}
