var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "98d00ce5-ba0b-4b74-8aad-ba0dd259c207",
    "title": "看懂纸层，调整遮挡顺序",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-main",
        "id": "2511b91e-512f-4508-ae1c-036ff3dfb5f2",
        "name": "左侧 · 看右上角的「此处纸层」",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "d9f8c193-8063-4657-914d-daa89a537890",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "55188256-45d6-4e2e-b137-686d04aff44b"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.09,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ea76344a-5551-4231-85ff-e180ed719879",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "55188256-45d6-4e2e-b137-686d04aff44b"
            ],
            "config": {
              "gesture": "hover",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c36748e9-864b-43ff-a631-eff894db2758",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "把鼠标停在左边的圆圈内。主图右上角只列出鼠标下方的纸层。这里从上到下是 F1、F2。看清后按空格。",
              "layout": "card",
              "side": "right",
              "offset": 12,
              "maxWidth": 280,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ce4e36dd-a12d-4a79-8f85-f8045ba41578",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [
              "55188256-45d6-4e2e-b137-686d04aff44b"
            ],
            "config": {
              "step": 2,
              "action": "inspectLayers",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请在圆圈内停一下，核对右上角的纸层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ec6bc4eb-c927-4a1d-bac7-6018ffb4596c",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "ce4e36dd-a12d-4a79-8f85-f8045ba41578",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "hybrid",
          "condition": {
            "op": "leaf",
            "moduleId": "ce4e36dd-a12d-4a79-8f85-f8045ba41578"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-main",
        "id": "794cec82-26ea-49e1-82f0-f029de650b05",
        "name": "中间 · 记住两个纸角的面号",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "1eccf369-ebda-466d-a751-78dc632f948e",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.09,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5b2e4c31-1db1-4610-b93a-3e6babd78fda",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "gesture": "hover",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f8687215-385e-4ff6-8890-fac858ca3fcd",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "移到中间。这里有三层，F1 盖住 F3，最下面的 F2 是底纸。记住两个纸角的编号 F1 和 F3，按空格继续。",
              "layout": "card",
              "side": "right",
              "offset": 12,
              "maxWidth": 280,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "375018ec-084e-4c09-bbe2-59b4f69366c0",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "step": 2,
              "action": "inspectLayers",
              "order": "F1、F3、F2",
              "face": 3,
              "under": 1,
              "errorText": "请在圆圈内停一下，核对右上角的纸层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d3f47897-2840-47e9-a2d5-c13b5632f169",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "375018ec-084e-4c09-bbe2-59b4f69366c0",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "hybrid",
          "condition": {
            "op": "leaf",
            "moduleId": "375018ec-084e-4c09-bbe2-59b4f69366c0"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-main",
        "id": "cee37b4e-198e-4284-845f-d20921c86011",
        "name": "右侧 · 当前纸面换了",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "920a20e8-5ddb-4cea-80e3-656a04bff90d",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "aebfb712-d126-44fa-8013-3d159268fde2"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.09,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "aa9cdf86-e4a9-4551-b4d6-66ed4178081f",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "aebfb712-d126-44fa-8013-3d159268fde2"
            ],
            "config": {
              "gesture": "hover",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f874c626-de5a-4bc9-9ef5-5fae700af49f",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "移到右边。这里没有 F1，右上角只显示 F3 和 F2。面号跟着纸面，层位取决于鼠标停在哪里。按空格继续。",
              "layout": "card",
              "side": "right",
              "offset": 12,
              "maxWidth": 280,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e2ab3b71-d94b-4092-af35-b5286ccb6968",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [
              "aebfb712-d126-44fa-8013-3d159268fde2"
            ],
            "config": {
              "step": 2,
              "action": "inspectLayers",
              "order": "F3、F2",
              "face": 3,
              "under": 1,
              "errorText": "请在圆圈内停一下，核对右上角的纸层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "702889f8-df95-43dc-832f-306212ced54d",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "e2ab3b71-d94b-4092-af35-b5286ccb6968",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "hybrid",
          "condition": {
            "op": "leaf",
            "moduleId": "e2ab3b71-d94b-4092-af35-b5286ccb6968"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "443f2810-b1ca-4c9d-b652-0ebb656c3316",
        "name": "方法一 · 调整层序",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "d5a06b1e-b7b9-4355-9874-1480c15f5313",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8adbe7e0-6fce-45af-b584-042a5ce27341",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7eec4be3-6eda-4eb2-ad40-ffd7fc800143",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "title": "",
              "body": "让原来在下面的 F3 盖住 F1。打开「调整层序」，先试试指定两个纸角的上下关系。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "27147165-1f4d-48bf-9818-7fee75b083f3",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "openOrder",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请按当前提示完成层序操作。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e70e2d71-f663-44a6-add0-8d54b68507c5",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "27147165-1f4d-48bf-9818-7fee75b083f3",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "27147165-1f4d-48bf-9818-7fee75b083f3"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "dbabf8ad-9ab2-4333-a856-60fea4cb5735",
        "name": "把 F3 设为上方纸面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "4d45d298-93fc-4715-ad99-ada6b3638e36",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "588275eb-cc0a-44ce-937c-e5e9af688feb"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "57e395ee-57f5-4c8f-afeb-54b9e80b8a86",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "588275eb-cc0a-44ce-937c-e5e9af688feb"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "245450fe-252e-4cf4-9f0c-35249e80874c",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "588275eb-cc0a-44ce-937c-e5e9af688feb"
            ],
            "config": {
              "title": "",
              "body": "在「指定上下关系」中，展开「上方纸面」，选 F3。它是原来被压住的纸角。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "099359ea-e765-4409-995a-cf1e7f75fa9b",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "chooseAbove",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请选原本在下方的纸角 F3。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "cba96fc8-8a75-44ce-91da-c60b7a1de4aa",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "099359ea-e765-4409-995a-cf1e7f75fa9b",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "099359ea-e765-4409-995a-cf1e7f75fa9b"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "28344254-1954-4c8e-96b4-20a8560a9610",
        "name": "把 F1 设为下方纸面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "84fa2d71-f31d-45ec-821d-ba7eb826628e",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "34d0eb4e-3013-4328-94d6-12df46f95aef"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ffbdda04-1fbe-45c0-959e-de0eb02c05b8",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "34d0eb4e-3013-4328-94d6-12df46f95aef"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "cf9317a7-7108-446c-93c2-56fc272264d7",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "34d0eb4e-3013-4328-94d6-12df46f95aef"
            ],
            "config": {
              "title": "",
              "body": "把「下方纸面」改为 F1。我们交换两个纸角的位置，底纸 F2 保持不变。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1e380a71-c0a8-472a-a624-6e363777e4e1",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "chooseBelow",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请选原本在上方的纸角 F1。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "84b82f6b-648c-4491-8cbd-6745e88da4a1",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "1e380a71-c0a8-472a-a624-6e363777e4e1",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "1e380a71-c0a8-472a-a624-6e363777e4e1"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "1482966a-06ee-47f7-8711-c7f20300f1e8",
        "name": "应用 F3 在 F1 上方",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "d12459a0-276c-41f1-bf53-c5d83ef01e1f",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "6c7b86b6-4cab-4e76-b3cb-b56a7f0323a1"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "bf24930c-a92f-4dee-bd1d-6ab6d77bfd5e",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "6c7b86b6-4cab-4e76-b3cb-b56a7f0323a1"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1f8424c7-c0e4-4d65-8480-91e4e6a2f116",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "6c7b86b6-4cab-4e76-b3cb-b56a7f0323a1"
            ],
            "config": {
              "title": "",
              "body": "核对上方是 F3、下方是 F1，再点「应用上下关系」。软件会保留这两张纸的上下关系。",
              "layout": "anchor",
              "side": "bottom",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "28423044-fdc6-4074-9427-4b5d53371d10",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "applyOrder",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请按当前提示完成层序操作。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7de7185c-64ac-4544-9fc5-4ddb27f2f195",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "28423044-fdc6-4074-9427-4b5d53371d10",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "28423044-fdc6-4074-9427-4b5d53371d10"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "b29b0248-dc39-4c6f-a3cd-2fe1a60a287b",
        "name": "完成调整，回到主图",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "0a7f7c99-22b7-4d48-8188-46e8f4171b73",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3b8d3ebf-6195-4a36-83a5-514fd8fdd1fb",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "14605b4f-421f-4623-b429-f357662c729a",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "title": "",
              "body": "点击「完成调整」，回到主图观察两个纸角相交的位置。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "9fb310d9-628a-4871-8d94-2137a5444d9e",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "closeOrder",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请按当前提示完成层序操作。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "880df533-5961-4301-bf0f-8eca47763d9f",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "9fb310d9-628a-4871-8d94-2137a5444d9e",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "9fb310d9-628a-4871-8d94-2137a5444d9e"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-main",
        "id": "a9639178-81d8-4c56-8886-edd5402469f6",
        "name": "查看指定关系后的效果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "eb2d1ed0-d29e-4dd9-aaec-c4c7faf71374",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.09,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7c842c21-4ea1-4b11-adc9-8a3baf88c4ff",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "gesture": "hover",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "053c3e92-c9e1-454c-ba45-7ef2ce83b330",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "再把鼠标停在重叠处。现在从上到下是 F3、F1、F2。看清折角的边线后按空格，练习会恢复到调整前。",
              "layout": "card",
              "side": "right",
              "offset": 12,
              "maxWidth": 280,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e313f76e-1150-4e47-aa42-615bec358d86",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "step": 2,
              "action": "inspectLayers",
              "order": "F3、F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请在圆圈内停一下，核对右上角的纸层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "48bfb7b9-cccc-475c-ac3f-6e035840c38e",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "e313f76e-1150-4e47-aa42-615bec358d86",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "hybrid",
          "condition": {
            "op": "leaf",
            "moduleId": "e313f76e-1150-4e47-aa42-615bec358d86"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "efe1c3eb-889f-481e-b287-13e31b06b288",
        "name": "方法二 · 直接改变层位",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "9387e256-7b03-45ab-9c02-fa01a364f624",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "bf94d12f-08fe-445a-b966-f98f7c924f66",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "902a2e87-63b9-4e5b-a016-59c1c4dc4285",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "title": "",
              "body": "已恢复原图，F1 又盖住了 F3。再次点击「调整层序」，这次直接把 F3 放到最上面。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "87b88881-cff9-41f9-8a53-6b721f59e8c0",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "openOrder",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请按当前提示完成层序操作。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "90e8eebb-535b-4c84-b0f2-6727e6461e16",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "87b88881-cff9-41f9-8a53-6b721f59e8c0",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "87b88881-cff9-41f9-8a53-6b721f59e8c0"
          }
        },
        "resetPractice": true
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "e24dd187-3de1-43dc-a999-3ba99f01b44c",
        "name": "在纸面列表中选择 F3",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "9f2b3c12-efe0-4a35-9c47-116f1f9ff11f",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "507f5c3d-8683-48dd-93a4-2fe72fda303d"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5316deee-0d59-4a4e-8329-425c6ca385c4",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "507f5c3d-8683-48dd-93a4-2fe72fda303d"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b1ab4875-67d8-492b-8c65-04aae24672e0",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "507f5c3d-8683-48dd-93a4-2fe72fda303d"
            ],
            "config": {
              "title": "",
              "body": "在下方纸面列表里点击 F3 这一行。第 2 层是它现在的位置，F3 是它的面号。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1183b4b0-3fe4-4b79-b308-fe7ea38446ad",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "selectLayer",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请选原本在下方的纸角 F3。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e0320f8f-60bf-476a-8dde-1e31ae8dbcd5",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "1183b4b0-3fe4-4b79-b308-fe7ea38446ad",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "1183b4b0-3fe4-4b79-b308-fe7ea38446ad"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "cec78072-76a1-4d95-a647-a647d351dd56",
        "name": "把选中的纸角置顶",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "afac3537-ee17-4da9-9f03-0b706db94f5e",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "09009e1b-db53-4935-80ac-3ca44e1d0cca"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f15a6e59-facd-4450-9a20-aacb3a6e5668",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "09009e1b-db53-4935-80ac-3ca44e1d0cca"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ddc1e09c-c822-4ac7-920e-9263670e52d1",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "09009e1b-db53-4935-80ac-3ca44e1d0cca"
            ],
            "config": {
              "title": "",
              "body": "点击「置顶」，把选中的 F3 移到当前视角的最上层。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fdc5f1f5-87c2-4726-926a-706037df667d",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "moveTop",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请按当前提示完成层序操作。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e8b7af9f-79ae-4a7e-977e-1cbc2a5bc518",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "fdc5f1f5-87c2-4726-926a-706037df667d",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "fdc5f1f5-87c2-4726-926a-706037df667d"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-window",
        "id": "2d5a0f02-d1ed-4d2d-a485-433d5da55ba2",
        "name": "完成调整",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "1f922813-2ece-4209-880f-59b8d12a6451",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "0225622f-9608-41f0-bfd2-1a01b34ccc44",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "gesture": "click",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "23e3f9a3-71b3-4b6f-946b-85a3aabacedf",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "a037cf9a-8b81-439f-8e41-63cbbc9b1bde"
            ],
            "config": {
              "title": "",
              "body": "点击「完成调整」，再次回到主图。",
              "layout": "anchor",
              "side": "right",
              "offset": 12,
              "maxWidth": 265,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a506fe21-184d-4590-91a7-b56386b9c7ea",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "closeOrder",
              "order": "F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请按当前提示完成层序操作。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "afeae31b-1ccf-4282-9cf4-0fc8a4abefb2",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "a506fe21-184d-4590-91a7-b56386b9c7ea",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "a506fe21-184d-4590-91a7-b56386b9c7ea"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "viewportId": "diagram-main",
        "id": "9ff366f2-6eb9-48b6-881e-5a6406f667fa",
        "name": "核对两种方法的结果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "3d179047-c210-4b82-a937-83eebef4e9a9",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "outline": true,
              "color": "#007d75",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.09,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.28,
              "priority": 0,
              "padding": 4
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "028ac848-1207-46cc-837e-1fdfa7b636cc",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "gesture": "hover",
              "duration": 2300,
              "hold": 530,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "82b8314e-67c4-4a61-b35b-3146a68131e9",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "这里又是 F3、F1、F2。指定关系能约束两张纸的先后，置顶则把所选纸面移到最上层。本例中，两种方法的遮挡效果相同。按空格完成。",
              "layout": "card",
              "side": "right",
              "offset": 12,
              "maxWidth": 280,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4e3d9147-ee1d-4e9b-a333-76c21f20b6e5",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [
              "016e7b50-6eda-40e1-94bd-bd5527b70715"
            ],
            "config": {
              "step": 2,
              "action": "inspectLayers",
              "order": "F3、F1、F2",
              "face": 3,
              "under": 1,
              "errorText": "请在圆圈内停一下，核对右上角的纸层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f13cb846-9b71-4bcc-9e89-9de44b9b6903",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "4e3d9147-ee1d-4e9b-a333-76c21f20b6e5",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2100
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "hybrid",
          "condition": {
            "op": "leaf",
            "moduleId": "4e3d9147-ee1d-4e9b-a333-76c21f20b6e5"
          }
        }
      }
    ],
    "targets": [
      {
        "id": "55188256-45d6-4e2e-b137-686d04aff44b",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "businessStepId": "10651d7a-0fce-45d1-9cb4-345a418a6854",
        "stateId": "de837bde-aea0-4e2d-8983-65eb4637f474",
        "locator": {
          "shape": "circle",
          "points": [
            [
              51,
              108
            ],
            [
              59,
              108
            ]
          ]
        }
      },
      {
        "id": "016e7b50-6eda-40e1-94bd-bd5527b70715",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "businessStepId": "10651d7a-0fce-45d1-9cb4-345a418a6854",
        "stateId": "de837bde-aea0-4e2d-8983-65eb4637f474",
        "locator": {
          "shape": "circle",
          "points": [
            [
              106,
              110
            ],
            [
              114,
              110
            ]
          ]
        }
      },
      {
        "id": "aebfb712-d126-44fa-8013-3d159268fde2",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "businessStepId": "10651d7a-0fce-45d1-9cb4-345a418a6854",
        "stateId": "de837bde-aea0-4e2d-8983-65eb4637f474",
        "locator": {
          "shape": "circle",
          "points": [
            [
              144,
              106
            ],
            [
              152,
              106
            ]
          ]
        }
      },
      {
        "id": "a037cf9a-8b81-439f-8e41-63cbbc9b1bde",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.layers.adjust",
          "role": "control"
        }
      },
      {
        "id": "588275eb-cc0a-44ce-937c-e5e9af688feb",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.layers.above",
          "role": "parameter"
        }
      },
      {
        "id": "34d0eb4e-3013-4328-94d6-12df46f95aef",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.layers.below",
          "role": "parameter"
        }
      },
      {
        "id": "6c7b86b6-4cab-4e76-b3cb-b56a7f0323a1",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.layers.apply",
          "role": "control"
        }
      },
      {
        "id": "507f5c3d-8683-48dd-93a4-2fe72fda303d",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.layers.select",
          "role": "control",
          "itemKey": "[\\"de837bde-aea0-4e2d-8983-65eb4637f474\\",null,\\"100000000,100000000;100000000,37500000;37500000,100000000\\"]"
        }
      },
      {
        "id": "09009e1b-db53-4935-80ac-3ca44e1d0cca",
        "workspaceId": "diagram",
        "documentRef": "layer-order-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.layers.top",
          "role": "control"
        }
      }
    ],
    "names": {
      "55188256-45d6-4e2e-b137-686d04aff44b": "左侧纸角",
      "016e7b50-6eda-40e1-94bd-bd5527b70715": "两角重叠处",
      "aebfb712-d126-44fa-8013-3d159268fde2": "右侧纸角",
      "a037cf9a-8b81-439f-8e41-63cbbc9b1bde": "调整层序或完成调整",
      "588275eb-cc0a-44ce-937c-e5e9af688feb": "上方纸面",
      "34d0eb4e-3013-4328-94d6-12df46f95aef": "下方纸面",
      "6c7b86b6-4cab-4e76-b3cb-b56a7f0323a1": "应用上下关系",
      "507f5c3d-8683-48dd-93a4-2fe72fda303d": "纸面 F3",
      "09009e1b-db53-4935-80ac-3ca44e1d0cca": "置顶"
    },
    "workspaceDependencies": []
  },
  "presentation": {
    "version": 1,
    "main": {
      "nodes": {}
    },
    "steps": {}
  }
}`;export{e as default};