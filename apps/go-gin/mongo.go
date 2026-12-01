package main

import (
	"context"
	"fmt"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// mongoStore persists to MongoDB. Documents use stable string _ids and the
// same field names as the canonical contract.
type mongoStore struct {
	client *mongo.Client
	db     *mongo.Database
}

func newMongoStore(uri, dbName string) (*mongoStore, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	client, err := mongo.Connect(ctx, options.Client().ApplyURI(uri))
	if err != nil {
		return nil, err
	}
	if err := client.Ping(ctx, nil); err != nil {
		return nil, fmt.Errorf("mongodb ping failed: %w", err)
	}
	return &mongoStore{client: client, db: client.Database(dbName)}, nil
}

// source tags records written by this API implementation.
const source = "go-gin"

func (s *mongoStore) Close(ctx context.Context) {
	_ = s.client.Disconnect(ctx)
}

func (s *mongoStore) coll(name string) *mongo.Collection {
	return s.db.Collection(name)
}

func newID(prefix string) string {
	return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
}

// ---- departments ----

func (s *mongoStore) ListDepartments() ([]Department, error) {
	ctx := context.Background()
	cur, err := s.coll("departments").Find(ctx, bson.M{}, options.Find().SetSort(bson.M{"_id": 1}))
	if err != nil {
		return nil, err
	}
	defer cur.Close(ctx)
	var out []Department
	if err := cur.All(ctx, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (s *mongoStore) GetDepartment(id string) (*Department, error) {
	ctx := context.Background()
	var d Department
	err := s.coll("departments").FindOne(ctx, bson.M{"_id": id}).Decode(&d)
	if err == mongo.ErrNoDocuments {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// ---- projects ----

func (s *mongoStore) ListProjects() ([]Project, error) {
	ctx := context.Background()
	cur, err := s.coll("projects").Find(ctx, bson.M{}, options.Find().SetSort(bson.M{"_id": 1}))
	if err != nil {
		return nil, err
	}
	defer cur.Close(ctx)
	var out []Project
	if err := cur.All(ctx, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (s *mongoStore) GetProject(id string) (*Project, error) {
	ctx := context.Background()
	var p Project
	err := s.coll("projects").FindOne(ctx, bson.M{"_id": id}).Decode(&p)
	if err == mongo.ErrNoDocuments {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (s *mongoStore) CreateProject(name, departmentID string) (Project, error) {
	ctx := context.Background()
	p := Project{ID: newID("proj"), Name: name, DepartmentID: departmentID, CreatedAt: now(), Source: source}
	_, err := s.coll("projects").InsertOne(ctx, p)
	return p, err
}

// ---- work items ----

func (s *mongoStore) ListWorkItems(projectID string) ([]WorkItem, error) {
	ctx := context.Background()
	filter := bson.M{}
	if projectID != "" {
		filter["project_id"] = projectID
	}
	cur, err := s.coll("work_items").Find(ctx, filter, options.Find().SetSort(bson.M{"_id": 1}))
	if err != nil {
		return nil, err
	}
	defer cur.Close(ctx)
	var out []WorkItem
	if err := cur.All(ctx, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (s *mongoStore) GetWorkItem(id string) (*WorkItem, error) {
	ctx := context.Background()
	var w WorkItem
	err := s.coll("work_items").FindOne(ctx, bson.M{"_id": id}).Decode(&w)
	if err == mongo.ErrNoDocuments {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &w, nil
}

func (s *mongoStore) CreateWorkItem(projectID, title, description string) (WorkItem, error) {
	ctx := context.Background()
	w := WorkItem{ID: newID("wi"), ProjectID: projectID, Title: title, Description: description, Status: "open", CreatedAt: now(), Source: source}
	_, err := s.coll("work_items").InsertOne(ctx, w)
	return w, err
}

func (s *mongoStore) AssignWorkItem(id, assignee string) (*WorkItem, error) {
	ctx := context.Background()
	res, err := s.coll("work_items").UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": bson.M{"assignee": assignee}})
	if err != nil {
		return nil, err
	}
	if res.MatchedCount == 0 {
		return nil, ErrNotFound
	}
	return s.GetWorkItem(id)
}

// ---- approvals ----

func (s *mongoStore) ListApprovals() ([]Approval, error) {
	ctx := context.Background()
	cur, err := s.coll("approvals").Find(ctx, bson.M{}, options.Find().SetSort(bson.M{"_id": 1}))
	if err != nil {
		return nil, err
	}
	defer cur.Close(ctx)
	var out []Approval
	if err := cur.All(ctx, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (s *mongoStore) CreateApproval(workItemID, requestedBy string) (Approval, error) {
	ctx := context.Background()
	a := Approval{ID: newID("ap"), WorkItemID: workItemID, RequestedBy: requestedBy, Status: "pending", Source: source}
	_, err := s.coll("approvals").InsertOne(ctx, a)
	return a, err
}

func (s *mongoStore) DecideApproval(id, status string) (*Approval, error) {
	ctx := context.Background()
	res, err := s.coll("approvals").UpdateOne(
		ctx,
		bson.M{"_id": id},
		bson.M{"$set": bson.M{"status": status, "decided_at": now()}},
	)
	if err != nil {
		return nil, err
	}
	if res.MatchedCount == 0 {
		return nil, ErrNotFound
	}
	var a Approval
	if err := s.coll("approvals").FindOne(ctx, bson.M{"_id": id}).Decode(&a); err != nil {
		return nil, err
	}
	return &a, nil
}
